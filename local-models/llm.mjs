// CPU-only local inference via the official llama.cpp llama-server executable.
// No network model downloads occur at runtime; the only requests are to a
// transient, randomly authenticated server listening on IPv4 loopback.
import { constants, accessSync, createReadStream, existsSync, openSync, readSync, closeSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { dirname, delimiter, isAbsolute, join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';

const here = dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(readFileSync(join(here,'llm-models.json'),'utf8'));
function deepFreeze(v) {
  if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); }
  return v;
}
export const LLM_MODELS = deepFreeze(raw);
const DEFAULT_DIR = process.env.NEXUS_LLM_MODEL_DIR || join(here,'weights');
const bundledBinary=join(here,'bin','llama',process.platform==='win32'?'llama-server.exe':'llama-server');
const DEFAULT_BINARY = process.env.LLAMA_SERVER || (existsSync(bundledBinary)?bundledBinary:'llama-server');

function executablePath(binary) {
  const candidates = isAbsolute(binary) || binary.includes('/') || binary.includes('\\')
    ? [resolve(binary)]
    : (process.env.PATH || '').split(delimiter).filter(Boolean).flatMap(p =>
      process.platform === 'win32' ? [join(p,binary),join(p,binary+'.exe')] : [join(p,binary)]);
  for (const candidate of candidates) {
    try {
      accessSync(candidate, constants.X_OK);
      const file=realpathSync(candidate);
      if (statSync(file).isFile()) return file;
    } catch {}
  }
  return null;
}
function modelFile(modelDir, name, expectedSize) {
  let fd;
  try {
    const root = realpathSync(resolve(modelDir));
    const file = realpathSync(join(root,name));
    const rel = relative(root,file);
    if (!rel || rel==='..' || rel.startsWith('..'+sep) || isAbsolute(rel)) return null;
    const stat=statSync(file);
    if (!stat.isFile() || stat.size<1024*1024 || (expectedSize && stat.size !== expectedSize)) return null;
    const magic=Buffer.alloc(4); fd=openSync(file,'r');
    if(readSync(fd,magic,0,4,0)!==4 || magic.toString('ascii')!=='GGUF') return null;
    return file;
  } catch { return null; }
  finally { if(fd!==undefined) closeSync(fd); }
}
export function modelStatus(modelId,{modelDir=DEFAULT_DIR,binary=DEFAULT_BINARY}={}) {
  const model=LLM_MODELS[modelId];
  if(!model) return {available:false,reason:'Modelo LLM desconocido.'};
  const exe=executablePath(binary), file=modelFile(modelDir,model.filename,model.size);
  if(!exe) return {available:false,reason:'Falta llama-server de llama.cpp.',modelId,missing:'binary'};
  if(!file) return {available:false,reason:'Faltan los pesos GGUF completos; descarga y valida el modelo.',modelId,missing:'weights'};
  return {available:true,modelId};
}
export function visionStatus(modelId="nexus-astrion",{modelDir=DEFAULT_DIR,binary=DEFAULT_BINARY}={}){
 const status=modelStatus(modelId,{modelDir,binary}),model=LLM_MODELS[modelId];
 if(!status.available)return status;
 if(!model?.vision||!modelFile(modelDir,model.vision.filename,model.vision.size))return {available:false,reason:"Falta el proyector visual verificado.",modelId,missing:"projector"};
 return {available:true,modelId};
}
export function validateImageBytes(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<33||bytes.length>1_500_000)throw Error("Imagen PNG inválida.");
 const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.readUInt32BE(8)!==13||b.toString("ascii",12,16)!=="IHDR")throw Error("Imagen PNG inválida.");
 const w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 if(!w||!h||w>768||h>768)throw Error("La imagen debe medir hasta 768 píxeles por lado.");
 return b;
}
function abortError(signal) { return signal?.reason instanceof Error ? signal.reason : new DOMException('Operación cancelada.','AbortError'); }
// Verify a pinned download before passing it to the native parser. A successful
// check is cached only for the same file identity and modification metadata.
const checkedFiles=new Map();
async function verifyPinnedFile(file,model,signal){
  if(!model.sha256)return;
  const stat=statSync(file);
  const identity=[stat.dev,stat.ino,stat.size,stat.mtimeMs,stat.ctimeMs].join(':');
  if(checkedFiles.get(file)===identity+':'+model.sha256)return;
  const hash=createHash('sha256');
  const stream=createReadStream(file,{highWaterMark:4*1024*1024,signal});
  for await(const bytes of stream)hash.update(bytes);
  const after=statSync(file);
  const later=[after.dev,after.ino,after.size,after.mtimeMs,after.ctimeMs].join(':');
  if(identity!==later||hash.digest('hex')!==model.sha256){
    checkedFiles.delete(file);
    throw new Error('Los pesos GGUF no coinciden con la revisión SHA-256 fijada. Verifica o descarga nuevamente.');
  }
  checkedFiles.set(file,identity+':'+model.sha256);
}
function ephemeralPort() {
  return new Promise((ok,fail)=>{
    const socket=createServer();
    socket.once('error',fail);
    socket.listen(0,'127.0.0.1',()=>{
      const port=socket.address().port;
      socket.close(e=>e?fail(e):ok(port));
    });
  });
}
function messagesFor(model,messages,imageBytes) {
  if(!Array.isArray(messages)||!messages.length||messages.length>128) throw new Error('Conversación no válida.');
  const clean=[];let total=0;
  for(const m of messages) {
    if(!m||!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()) throw new Error('Conversación no válida.');
    if(m.content.length>16000||(total+=m.content.length)>128000) throw new Error('Conversación demasiado extensa.');
    clean.push({role:m.role,content:m.content});
  }
  if(clean.at(-1).role!=='user') throw new Error('La conversación debe terminar con un mensaje del usuario.');
  // Qwen3-Instruct-2507 is non-thinking; do not insert /think or force a
  // custom chat template. llama.cpp applies the exact GGUF chat template.
  if(imageBytes){if(!model.vision)throw Error("Este modelo no admite visión.");const b=validateImageBytes(imageBytes);const last=clean.at(-1);last.content=[{type:"text",text:last.content},{type:"image_url",image_url:{url:"data:image/png;base64,"+b.toString("base64")}}];}
  return clean;
}
let running=false;
export async function runLLM({
  modelId,messages,imageBytes,signal,onToken=()=>{},modelDir=DEFAULT_DIR,binary=DEFAULT_BINARY,
  maxTokens=512,contextSize=4096,startupTimeoutMs=180000,generationTimeoutMs=300000,threads
}={}) {
  if(running) throw new Error('Hay otro modelo local ejecutándose.');
  const model=LLM_MODELS[modelId], status=imageBytes?visionStatus(modelId,{modelDir,binary}):modelStatus(modelId,{modelDir,binary});
  if(!status.available) throw new Error(status.reason);
  if(signal?.aborted) throw abortError(signal);
  const input=messagesFor(model,messages,imageBytes);
  if(!Number.isSafeInteger(maxTokens)||maxTokens<1||maxTokens>2048) throw new Error('Límite de tokens no válido.');
  if(!Number.isSafeInteger(contextSize)||contextSize<1024||contextSize>8192||maxTokens>=contextSize) throw new Error('Contexto no válido.');
  const cpu=typeof availableParallelism==='function' ? availableParallelism() : 2;
  const workers=threads===undefined?Math.max(1,Math.min(4,cpu)):Math.max(1,Math.min(cpu,16,Math.floor(Number(threads)||1)));
  if(!Number.isSafeInteger(startupTimeoutMs)||startupTimeoutMs<1000||startupTimeoutMs>600000||
     !Number.isSafeInteger(generationTimeoutMs)||generationTimeoutMs<1000||generationTimeoutMs>900000) throw new Error('Tiempo límite no válido.');
  running=true;
  let child,childError=null,exited=false,exitWait=null;
  let timer;
  const localAbort=new AbortController();
  const cancel=()=>localAbort.abort(abortError(signal));
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted) cancel();
  const setDeadline=(ms,message)=>{
    if(timer) clearTimeout(timer);
    timer=setTimeout(()=>localAbort.abort(new Error(message)),ms); timer.unref?.();
  };
  try {
    const exe=executablePath(binary), file=modelFile(modelDir,model.filename,model.size);
    const projector=imageBytes?modelFile(modelDir,model.vision.filename,model.vision.size):null;
    if(!exe||!file||(imageBytes&&!projector)) throw new Error('El motor o los pesos locales dejaron de estar disponibles.');
    setDeadline(startupTimeoutMs,'El modelo no terminó de verificarse a tiempo.');
    await verifyPinnedFile(file,model,localAbort.signal);
    if(projector)await verifyPinnedFile(projector,model.vision,localAbort.signal);
    const port=await ephemeralPort(), secret=randomBytes(32).toString('hex');
    if(localAbort.signal.aborted) throw abortError(localAbort.signal);
    const base='http://127.0.0.1:'+port, headers={Authorization:'Bearer '+secret};
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^LLAMA_(?:ARG_|API_KEY)/i.test(k)));
    child=spawn(exe,['--model',file,'--host','127.0.0.1','--port',String(port),'--api-key',secret,
      '--alias',modelId,'--ctx-size',String(contextSize),'--n-gpu-layers','0','--threads',String(workers),
      '--parallel','1','--batch-size',projector?'128':'512','--ubatch-size',projector?'64':'128','--jinja','--no-webui',
      ...(model.disableThinking?['--chat-template-kwargs','{"enable_thinking":false}','--reasoning-budget','0','--no-warmup']:[]),
      ...(projector?['--mmproj',projector,'--no-mmproj-offload','--image-min-tokens','64','--image-max-tokens','512']:[])],{shell:false,stdio:['ignore','ignore','ignore'],env,windowsHide:true,cwd:dirname(exe)});
    exitWait=new Promise(ok=>{
      child.once('error',e=>{childError=e;exited=true;ok();});
      child.once('close',()=>{exited=true;ok();});
    });
    setDeadline(startupTimeoutMs,'El modelo no terminó de cargarse a tiempo.');
    while(true){
      if(localAbort.signal.aborted) throw abortError(localAbort.signal);
      if(exited) throw new Error(childError?'No se pudo iniciar llama-server.':'llama-server terminó antes de cargar los pesos. Comprueba que el GGUF es compatible y que hay RAM suficiente.');
      try{
        const r=await fetch(base+'/health',{headers,signal:AbortSignal.any([localAbort.signal,AbortSignal.timeout(1500)])});
        if(r.ok && (await r.json()).status==='ok') break;
      }catch(e){ if(localAbort.signal.aborted) throw abortError(localAbort.signal); }
      await wait(250,undefined,{signal:localAbort.signal}).catch(e=>{throw abortError(localAbort.signal);});
    }
    setDeadline(generationTimeoutMs,'El modelo superó el tiempo máximo de generación.');
    const response=await fetch(base+'/v1/chat/completions',{
      method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({model:modelId,messages:input,stream:true,max_tokens:maxTokens,temperature:0.35,top_p:0.9}),
      signal:localAbort.signal
    });
    if(!response.ok) throw new Error('El motor local no aceptó la conversación (HTTP '+response.status+'). Reduce el contexto o comprueba el GGUF.');
    if(!response.body) throw new Error('El motor local no devolvió datos de inferencia.');
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let pending='',text='',done=false;
    function line(value) {
      if(!value.startsWith('data:')) return;
      const data=value.slice(5).trim();
      if(data==='[DONE]'){done=true;return;}
      if(!data)return;
      let event;try{event=JSON.parse(data);}catch{return;}
      if(event.error)throw new Error('Error de inferencia local.');
      const fragment=event.choices?.[0]?.delta?.content;
      if(typeof fragment==='string'&&fragment.length){
        text+=fragment;
        if(text.length>512000) throw new Error('Respuesta local demasiado extensa.');
        onToken(text);
      }
    }
    try {
      while(!done){
        const read=await reader.read();
        pending+=decoder.decode(read.value||new Uint8Array(),{stream:!read.done});
        const lines=pending.split(/\r?\n/); pending=lines.pop();
        for(const current of lines) line(current);
        if(read.done){if(pending) line(pending);break;}
        if(pending.length>1024*1024)throw new Error('Flujo de inferencia no válido.');
      }
    } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
    if(localAbort.signal.aborted) throw abortError(localAbort.signal);
    if(!done)throw new Error('El modelo terminó la respuesta de forma inesperada.');
    if(!text.trim())throw new Error('El modelo no produjo una respuesta.');
    return text;
  }catch(e){
    if(localAbort.signal.aborted)throw abortError(localAbort.signal);
    throw e;
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
    localAbort.abort();
    if(child&&!exited){
      try{child.kill('SIGTERM');}catch{}
      await Promise.race([exitWait,wait(1200)]);
      if(!exited){try{child.kill('SIGKILL');}catch{}await Promise.race([exitWait,wait(1200)]);}
    }
    running=false;
  }
}
