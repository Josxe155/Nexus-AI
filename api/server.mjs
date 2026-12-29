// Nexus AI local developer API. Run only on a trusted local device.
// No external inference, packages, Firebase credentials, or browser CORS.
import http from "node:http";
import {readFile} from "node:fs/promises";
import {createHash, randomBytes, timingSafeEqual} from "node:crypto";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {NexusCPU, parseSafeTensors} from "../browser/engine.mjs";
import {calculate} from "../browser/tools.mjs";

const ROOT = new URL("../models/nexus-mini/", import.meta.url);
const MAX_BODY = 16 * 1024;
const HOST = "127.0.0.1";
const VERSION = "0.1.0-experimental";
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const hash = x => createHash("sha256").update(x).digest();
export function createApiKey() {
  return "nexus_local_" + randomBytes(32).toString("base64url");
}
async function loadModel() {
  const [config, tokenizer, file] = await Promise.all([
    readFile(new URL("config.json", ROOT), "utf8").then(JSON.parse),
    readFile(new URL("tokenizer.json", ROOT), "utf8").then(JSON.parse),
    readFile(new URL("model.safetensors", ROOT))
  ]);
  const model = new NexusCPU(config, tokenizer,
    parseSafeTensors(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));
  return {model, config};
}
function send(res, status, data, extra = {}) {
  if (res.destroyed || res.writableEnded) return;
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, {"Content-Type":"application/json; charset=utf-8",
    "Content-Length":body.length,"Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff", "Referrer-Policy":"no-referrer", ...extra});
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size=0, chunks=[], done=false;
    const finish=(err, value)=>{
      if(done)return;done=true;clearTimeout(timer);
      if(err){chunks=[];reject(err);}else resolve(value);
    };
    const timer=setTimeout(()=>finish(new HttpError(408,"Tiempo de carga agotado.")), 5000);
    timer.unref?.();
    req.on("data", chunk=>{
      if(done)return;
      size+=chunk.length;
      if(size>MAX_BODY){finish(new HttpError(413,"Solicitud demasiado grande."));return;}
      chunks.push(chunk);
    });
    req.on("end", ()=>{
      if(done)return;
      try{finish(null, JSON.parse(Buffer.concat(chunks).toString("utf8")));}
      catch{finish(new HttpError(400,"JSON inválido."));}
    });
    req.on("error", ()=>finish(new HttpError(400,"Solicitud interrumpida.")));
    req.on("aborted", ()=>finish(new HttpError(400,"Solicitud interrumpida.")));
  });
}
function validateMessage(input) {
  if (!input || typeof input!=="object" || Array.isArray(input)) throw new HttpError(400,"Se esperaba un objeto JSON.");
  const {message, history=[], sample=false} = input;
  if(typeof message!=="string" || !message.trim() || message.length>1000)
    throw new HttpError(400,"Escribe un mensaje de 1 a 1000 caracteres.");
  if(typeof sample!=="boolean") throw new HttpError(400,"sample debe ser booleano.");
  if(!Array.isArray(history)||history.length>8||history.length%2||
    history.some((item,i)=>!item||typeof item!=="object"||Array.isArray(item)||
      item.role !== (i%2===0?"user":"assistant")||typeof item.content!=="string"||
      !item.content.trim()||item.content.length>1000))
    throw new HttpError(400,"history debe contener hasta cuatro pares user/assistant, de hasta 1000 caracteres por mensaje.");
  return {message:message.trim(), history, sample};
}
function validHost(req, server) {
  const port=server.address()?.port;
  // Prevent requests addressed to another hostname (DNS rebinding).
  return req.headers.host === HOST + ":" + port ||
    req.headers.host === "localhost:" + port;
}
export async function createLocalApi({apiKey=createApiKey(), limit=20}={}) {
  if(typeof apiKey!=="string"||apiKey.length<32||apiKey.length>200||!/^[-a-zA-Z0-9_]+$/.test(apiKey))
    throw Error("NEXUS_API_KEY debe tener de 32 a 200 caracteres alfanuméricos, guiones o guiones bajos.");
  if(!Number.isInteger(limit)||limit<1||limit>100)throw Error("Límite inválido.");
  const secretHash = hash(apiKey);
  const {model,config}=await loadModel();
  let busy=false, arrivals=[];
  const server=http.createServer({requestTimeout:7000,headersTimeout:5000,keepAliveTimeout:1000,maxHeaderSize:8192},async(req,res)=>{
    const respondError=(error)=>send(res,error.status||500,{error:error.status?error.message:"No se pudo completar la solicitud."},
      error.status===413||error.status===408?{"Connection":"close"}:{});
    try{
      // This local API intentionally does not accept browser or cross-origin calls.
      if(!validHost(req,server)||req.headers.origin!==undefined||
          (req.headers["sec-fetch-site"]&&req.headers["sec-fetch-site"]!=="none"))
        return send(res,403,{error:"Solo se aceptan clientes locales de línea de comandos o aplicaciones de confianza."});
      const auth=req.headers.authorization;
      const provided=typeof auth==="string"&&auth.startsWith("Bearer ")?auth.slice(7):"";
      if(!timingSafeEqual(hash(provided),secretHash))
        return send(res,401,{error:"Clave API requerida o incorrecta."},{"WWW-Authenticate":"Bearer"});
      const info={model:"nexus-mini",version:VERSION,experimental:true,parameters:config.training.parameters,
        context_tokens:config.architecture.context,execution:"local-cpu"};
      if(req.method==="GET"&&req.url==="/v1/models")return send(res,200,{data:[info]});
      if(req.method!=="POST"||req.url!=="/v1/chat")return send(res,404,{error:"Ruta no encontrada."});
      if(!/^application\/json(?:\s*;|\s*$)/i.test(req.headers["content-type"]||""))
        return send(res,415,{error:"Usa Content-Type: application/json."});
      if(req.headers["content-length"]&&Number(req.headers["content-length"])>MAX_BODY)
        return send(res,413,{error:"Solicitud demasiado grande."},{"Connection":"close"});
      const now=Date.now();arrivals=arrivals.filter(t=>now-t<60000);
      if(arrivals.length>=limit)return send(res,429,{error:"Límite local por minuto alcanzado."},{"Retry-After":Math.max(1,Math.ceil((60000-now+arrivals[0])/1000)).toString()});
      if(busy)return send(res,429,{error:"Nexus AI está atendiendo otra solicitud."},{"Retry-After":"1"});
      arrivals.push(now);busy=true;
      const signal={aborted:false},disconnect=()=>{signal.aborted=true;};
      res.once("close",disconnect);
      try{
        const input=validateMessage(await readBody(req));
        if(signal.aborted)return;
        const math=calculate(input.message);
        let answer,tool;
        if(math){answer=math.answer;tool=math.tool;}
        else{
          try {model.prompt(input.message,[]);}
          catch {throw new HttpError(422,"El contexto del modelo es pequeño. Escribe una pregunta más breve.");}
          answer=await model.generate(input.message,input.history,()=>{},signal,{sample:input.sample});
          if(!answer&&!signal.aborted&&!input.sample)answer=await model.generate(input.message,input.history,()=>{},signal,{sample:true});
        }
        if(!signal.aborted)send(res,200,{...info,answer:answer||"",...(tool?{tool}:{}),status:answer?"done":"empty"});
      }finally{busy=false;res.removeListener("close",disconnect);}
    }catch(error){respondError(error);}
  });
  server.maxConnections=12;
  server.maxRequestsPerSocket=10;
  // Prevent accidental binding to non-loopback interfaces even via the helper.
  const listen=(port=8765)=>new Promise((resolve,reject)=>{
    if(!Number.isInteger(port)||port<0||port>65535)return reject(Error("Puerto inválido."));
    server.once("error",reject);
    server.listen(port,HOST,()=>{server.removeListener("error",reject);resolve(server.address());});
  });
  const close=()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  return {listen,close,apiKey};
}
async function main(){
  const port=Number(process.env.NEXUS_API_PORT??8765);
  const supplied=process.env.NEXUS_API_KEY;
  const api=await createLocalApi(supplied===undefined?{}:{apiKey:supplied});
  const address=await api.listen(port);
  console.error("Nexus AI API local: http://127.0.0.1:"+address.port);
  if(supplied===undefined)console.error("Clave API local (privada, válida hasta detener el proceso): "+api.apiKey);
  else console.error("Clave API recibida mediante NEXUS_API_KEY; no se mostrará.");
  console.error("Modelo experimental en CPU. No expongas el puerto a internet.");
  const stop=()=>{api.close().then(()=>process.exit(0),()=>process.exit(1));};
  process.once("SIGINT",stop);process.once("SIGTERM",stop);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  main().catch(error=>{console.error(error.message);process.exitCode=1;});
