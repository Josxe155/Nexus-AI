// Nexus AI advanced models: a user-started local CPU companion. It cannot
// access Firebase credentials, arbitrary files, remote hosts or shell commands.
import http from "node:http";
import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {readFile,stat} from "node:fs/promises";
import {resolve,sep,extname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {LLM_MODELS,modelStatus,visionStatus,validateImageBytes,runLLM} from "./llm.mjs";
import {imageStatus,runImage} from "./image.mjs";
import {INSTALL_IDS,installLocalModel} from "./install-model.mjs";
import {voiceStatus,runVoice} from "./voice.mjs";
const ROOT=fileURLToPath(new URL("../dist-firebase/",import.meta.url));
const HASH=v=>createHash("sha256").update(v).digest();
const MAX_JSON=48*1024,MAX_AUDIO=4*1024*1024,MAX_VISION=2_100_000;
const ALLOWED=new Set(["https://nexus-ia-web.web.app","https://nexus-ia-web.firebaseapp.com"]);
const mime={".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".json":"application/json",".safetensors":"application/octet-stream"};
export const generatePairingKey=()=>"nexus_models_"+randomBytes(32).toString("base64url");
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const boolStatus=s=>typeof s==="boolean"?{available:s}:s;
function modelIds(){return Array.isArray(LLM_MODELS)?LLM_MODELS.map(m=>m.id):Object.keys(LLM_MODELS);}
function validateMessages(value){
 if(!Array.isArray(value)||!value.length||value.length>25||value.at(-1)?.role!=="user")throw new HttpError(400,"Conversación inválida.");
 let count=0;const out=value.map((m,i)=>{
  if(!m||typeof m.content!=="string"||!m.content.trim()||m.content.length>4000||m.role!==(i%2===0?"user":"assistant"))throw new HttpError(400,"Mensajes inválidos.");
  count+=m.content.length;return {role:m.role,content:m.content};
 });
 if(count>24000)throw new HttpError(413,"Conversación demasiado larga para esta solicitud.");
 return out;
}
async function body(req,limit){
 const raw=req.headers["content-length"];if(raw&&(!/^\d+$/.test(raw)||Number(raw)>limit))throw new HttpError(413,"Solicitud demasiado grande.");
 const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>limit)throw new HttpError(413,"Solicitud demasiado grande.");chunks.push(c);}
 return Buffer.concat(chunks);
}
async function jsonBody(req,limit=MAX_JSON){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||""))throw new HttpError(415,"Se requiere JSON.");
 try{return JSON.parse((await body(req,limit)).toString("utf8"));}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,"JSON inválido.");}
}
const errText=e=>e?.status?e.message:"El motor no completó la solicitud. Revisa su terminal y los archivos del modelo.";
export function createModelServer({key=generatePairingKey(),root=ROOT,adapters={llm:runLLM,image:runImage,voice:runVoice,install:installLocalModel},statusAdapters={llm:modelStatus,vision:()=>process.env.NEXUS_EXPERIMENTAL_VISION==="1"?visionStatus():{available:false},image:imageStatus,voice:voiceStatus}}={}){
 if(typeof key!=="string"||!/^[-_A-Za-z0-9]{32,120}$/.test(key))throw Error("Clave de emparejamiento inválida.");
 const secret=HASH(key);let running=false;
 const server=http.createServer({requestTimeout:15000,headersTimeout:5000,keepAliveTimeout:2000,maxHeaderSize:8192},async(req,res)=>{
  const port=server.address()?.port, host=req.headers.host,origin=req.headers.origin;
  const loopback=new Set(["127.0.0.1:"+port,"localhost:"+port]);
  const ownOrigin=new Set(["http://127.0.0.1:"+port,"http://localhost:"+port]);
  const cors=origin&&(ALLOWED.has(origin)||ownOrigin.has(origin))?{"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Private-Network":"true"}:{};
  const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",...cors};
  const send=(status,data,more={})=>{if(res.destroyed||res.writableEnded)return;const b=Buffer.from(JSON.stringify(data));res.writeHead(status,{...headers,"Content-Type":"application/json; charset=utf-8","Content-Length":b.length,...more});res.end(b);};
  if(!loopback.has(host)||origin&&!ALLOWED.has(origin)&&!ownOrigin.has(origin))return send(403,{error:"Origen no autorizado."});
  const url=new URL(req.url,"http://127.0.0.1");
  if(req.method==="GET"&&!url.pathname.startsWith("/v1/")){
   // Only freshly built public assets, never server code or private files.
   let path;try{const name=decodeURIComponent(url.pathname).replace(/^\/+/, "")||"index.html";path=resolve(root,name);if(!path.startsWith(resolve(root)+sep)||!Object.hasOwn(mime,extname(path)))throw Error();const info=await stat(path);if(!info.isFile()||info.size>20*1024*1024)throw Error();const payload=await readFile(path);res.writeHead(200,{...headers,"Content-Type":mime[extname(path)],"Content-Length":payload.length,"Cross-Origin-Resource-Policy":"same-origin"});res.end(payload);}catch{return send(404,{error:"Construye primero la web con python scripts/build_firebase.py."});}return;
  }
  if(req.method==="OPTIONS"&&origin&&url.pathname.startsWith("/v1/")){res.writeHead(204,headers);res.end();return;}
  const auth=req.headers.authorization;
  if(!timingSafeEqual(HASH(typeof auth==="string"&&auth.startsWith("Bearer ")?auth.slice(7):""),secret))return send(401,{error:"Clave del motor local requerida."});
  if(req.method==="GET"&&url.pathname==="/v1/models"){
   const data=await Promise.all(modelIds().map(async id=>({id,kind:"text",...boolStatus(await statusAdapters.llm(id))})));
   data.push({id:"nexus-astrion-vision",kind:"vision",...boolStatus(await (statusAdapters.vision?.()??{available:false}))},{id:"nexus-vision-pro",kind:"image",...boolStatus(await statusAdapters.image())},{id:"nexus-live-whisper",kind:"voice",...boolStatus(await statusAdapters.voice())});
   // No local filesystem paths or private error detail in the listing.
   return send(200,{data:data.map(m=>({id:m.id,kind:m.kind,available:m.available===true})),runtime:"nexus-local-models",version:1});
  }
  if(req.method!=="POST"||!["/v1/chat","/v1/analyze-image","/v1/image","/v1/voice","/v1/install"].includes(url.pathname))return send(404,{error:"Ruta no disponible."});
  if(running)return send(429,{error:"Hay otro modelo ejecutándose. Espera o detén la tarea."});
  running=true;
  const controller=new AbortController(),disconnect=()=>controller.abort();
  res.once("close",disconnect);
  try{
   if(url.pathname==="/v1/install"){
    const input=await jsonBody(req,2048);
    if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["model","acceptLicense"].includes(k))||!INSTALL_IDS.includes(input.model))throw new HttpError(400,"Modelo no instalable.");
    if(input.model==="nexus-vision-pro"&&input.acceptLicense!==true)throw new HttpError(400,"Se requiere aceptar la licencia CreativeML Open RAIL-M.");
    if(typeof adapters.install!=="function")throw new HttpError(409,"Actualiza el motor local para instalar desde Nexus.");
    res.writeHead(200,{...headers,"Content-Type":"application/x-ndjson; charset=utf-8","X-Accel-Buffering":"no"});res.flushHeaders();
    const emit=(type,obj={})=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify({type,...obj})+"\n");};
    try{
     const answer=await adapters.install({id:input.model,acceptLicense:input.acceptLicense===true,signal:controller.signal,onStatus:text=>emit("status",{text:String(text).slice(0,150)})});
     if(!controller.signal.aborted){emit("done",{answer:String(answer).slice(0,200)});res.end();}
    }catch(e){if(!controller.signal.aborted){emit("error",{text:"No se completó la instalación. Comprueba Python, el espacio y la conexión."});res.end();}}
   }else if(url.pathname==="/v1/chat"||url.pathname==="/v1/analyze-image"){
    const visual=url.pathname==="/v1/analyze-image",input=await jsonBody(req,visual?MAX_VISION:MAX_JSON);
    const model=visual?"nexus-astrion":input?.model;
    if(!modelIds().includes(model))throw new HttpError(400,"Modelo no reconocido.");
    let imageBytes;let messages;
    if(visual){
     if(typeof input?.prompt!=="string"||!input.prompt.trim()||input.prompt.length>800||typeof input.image!=="string"||input.image.length>2_000_000||!/^[A-Za-z0-9+/]+={0,2}$/.test(input.image))throw new HttpError(400,"Envía una imagen PNG y una pregunta válida.");
     try{imageBytes=validateImageBytes(Buffer.from(input.image,"base64"));}catch(e){throw new HttpError(400,e.message);}
     messages=validateMessages([{role:"user",content:input.prompt.trim()}]);
     if(!boolStatus(await (statusAdapters.vision?.()??{available:false}))?.available)throw new HttpError(409,"Instala Astrion y su proyector visual.");
    }else messages=validateMessages(input.messages);
    if(!boolStatus(await statusAdapters.llm(model))?.available)throw new HttpError(409,"Instala el modelo y el motor local antes de seleccionarlo.");
    res.writeHead(200,{...headers,"Content-Type":"application/x-ndjson; charset=utf-8","X-Accel-Buffering":"no"});res.flushHeaders();
    const emit=(type,obj={})=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify({type,...obj})+"\n");};
    emit("status",{text:"Cargando modelo preentrenado en el dispositivo…"});
    try{
     const answer=await adapters.llm({modelId:model,messages,...(imageBytes?{imageBytes}:{}),signal:controller.signal,onToken:text=>emit("token",{text:String(text).slice(0,16000)}),maxTokens:visual?192:384,...(model==="nexus-astrion"?{contextSize:visual?1024:2048}:{})});
     if(!controller.signal.aborted){emit("done",{answer:String(answer||"").slice(0,16000)});res.end();}
    }catch(e){if(!controller.signal.aborted){emit("error",{text:errText(e)});res.end();}}
   }else if(url.pathname==="/v1/image"){
    const input=await jsonBody(req);
    if(typeof input?.prompt!=="string"||!input.prompt.trim()||input.prompt.length>800)throw new HttpError(400,"Describe la imagen (máximo 800 caracteres).");
    if(!boolStatus(await statusAdapters.image())?.available)throw new HttpError(409,"Instala Stable Diffusion en el motor local.");
    const out=await adapters.image({prompt:input.prompt.trim(),width:512,height:512,steps:20,signal:controller.signal});
    if(!Buffer.isBuffer(out.data)||out.data.length>8*1024*1024||out.data.length<8)throw Error("Salida PNG inválida.");
    return send(200,{image:out.data.toString("base64"),mimeType:"image/png",seed:out.seed,width:out.width,height:out.height,model:out.model});
   }else{
    if(!/^audio\/wav(?:\s*;|$)/i.test(req.headers["content-type"]||""))throw new HttpError(415,"Audio WAV mono requerido.");
    if(!boolStatus(await statusAdapters.voice())?.available)throw new HttpError(409,"Instala Whisper en el motor local.");
    const audioBytes=await body(req,MAX_AUDIO);
    const out=await adapters.voice({audioBytes,signal:controller.signal,language:"auto"});
    return send(200,{text:String(out.text||"").slice(0,16000),model:out.model,language:out.language});
   }
  }catch(e){if(!res.headersSent)send(e.status||500,{error:errText(e)});else if(!res.writableEnded)res.end();}
  finally{running=false;res.removeListener("close",disconnect);}
 });
 server.maxConnections=12;
 return {server,key,listen:(port=8766)=>new Promise((ok,fail)=>{if(!Number.isInteger(port)||port<0||port>65535)return fail(Error("Puerto inválido."));server.once("error",fail);server.listen(port,"127.0.0.1",()=>{server.removeListener("error",fail);ok(server.address());});}),close:()=>new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const modelServer=createModelServer();
 const addr=await modelServer.listen();
 console.log("Nexus AI · Modelos locales · http://127.0.0.1:"+addr.port);
 console.log("Clave de emparejamiento (solo para tu dispositivo): "+modelServer.key);
 console.log("Abre Nexus AI → Seleccionar modelo → Motor local. No compartas la clave.");
}
