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
// Meta weights are not distributed by us. Check bounded GGUF metadata so
// unrelated architectures cannot masquerade as the requested Llama profile.
// Metadata can be forged; this does NOT replace verifying source/licence/hash.
function matchesMetaProfile(file){
  let fd;
  try{
    fd=openSync(file,'r');
    const buffer=Buffer.alloc(Math.min(statSync(file).size,8*1024*1024));
    const end=readSync(fd,buffer,0,buffer.length,0);let pos=4;
    const take=n=>{if(!Number.isSafeInteger(n)||n<0||pos+n>end)throw Error('GGUF metadata exceeds limit');const at=pos;pos+=n;return at;};
    const u32=()=>buffer.readUInt32LE(take(4));
    const u64=()=>{const n=buffer.readBigUInt64LE(take(8));if(n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('GGUF metadata value exceeds limit');return Number(n);};
    const str=(read=true)=>{const n=u64();const at=take(n);return read?buffer.toString('utf8',at,at+n):null;};
    const numericSizes={0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8};
    const value=(type,read)=>{
      if(type===8)return str(read);
      if(type===9){const item=u32(),n=u64();if(item===8){if(n>500000)throw Error('GGUF array limit');for(let j=0;j<n;j++)str(false);}else{const unit=numericSizes[item];if(!unit)throw Error('GGUF unsupported array');take(n*unit);}return null;}
      const n=numericSizes[type];if(!n)throw Error('GGUF unknown value type');
      const at=take(n);if(!read)return null;
      if(type===4)return buffer.readUInt32LE(at);
      if(type===10){const x=buffer.readBigUInt64LE(at);return x<=BigInt(Number.MAX_SAFE_INTEGER)?Number(x):null;}
      return null;
    };
    const version=u32();if(version!==2&&version!==3)return false;
    u64();const count=u64();if(count<1||count>4096)return false;
    const want=new Set(['general.architecture','general.name','general.basename','general.version','general.finetune','general.size_label','llama.block_count','llama.embedding_length','llama.attention.head_count','llama.attention.head_count_kv','llama.context_length']);
    const meta={};
    const compatible=()=>{
      const identity=[meta['general.name'],meta['general.basename'],meta['general.version'],meta['general.finetune'],meta['general.size_label']].filter(Boolean).join(' ').toLowerCase();
      return meta['general.architecture']==='llama'&&meta['llama.block_count']===32&&meta['llama.embedding_length']===4096&&
        meta['llama.attention.head_count']===32&&meta['llama.attention.head_count_kv']===8&&meta['llama.context_length']>=131072&&
        /llama/.test(identity)&&/3[. _-]1(?:\D|$)/.test(identity)&&/\b8\s*b\b/.test(identity)&&/instruct/.test(identity);
    };
    for(let i=0;i<count;i++){
      const k=str(),type=u32(),v=value(type,want.has(k));
      if(want.has(k))meta[k]=v;
      if(compatible())return true;
    }
    return false;
  }catch{return false;}finally{if(fd!==undefined)closeSync(fd);}
}
export function modelStatus(modelId,{modelDir=DEFAULT_DIR,binary=DEFAULT_BINARY}={}) {
  const model=LLM_MODELS[modelId];
  if(!model) return {available:false,reason:'Modelo LLM desconocido.'};
  const exe=executablePath(binary), file=modelFile(modelDir,model.filename,model.size);
  if(!exe) return {available:false,reason:'Falta llama-server de llama.cpp.',modelId,missing:'binary'};
  if(!file) return {available:false,reason:model.userProvided?'Falta el GGUF obtenido legítimamente por el usuario.':'Faltan los pesos GGUF completos; descarga y valida el modelo.',modelId,missing:'weights'};
  if(model.userProvided&&!matchesMetaProfile(file))return {available:false,reason:'Los metadatos GGUF no identifican Llama 3.1 8B Instruct. Obtén el modelo permitido de una fuente legítima.',modelId,missing:'metadata'};
  return {available:true,modelId};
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
function messagesFor(model,messages) {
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
  return clean;
}
let running=false;
export async function runLLM({
  modelId,messages,signal,onToken=()=>{},modelDir=DEFAULT_DIR,binary=DEFAULT_BINARY,
  maxTokens=512,contextSize=4096,startupTimeoutMs=180000,generationTimeoutMs=300000,threads
}={}) {
  if(running) throw new Error('Hay otro modelo local ejecutándose.');
  const model=LLM_MODELS[modelId], status=modelStatus(modelId,{modelDir,binary});
  if(!status.available) throw new Error(status.reason);
  if(signal?.aborted) throw abortError(signal);
  const input=messagesFor(model,messages);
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
    if(!exe||!file||(model.userProvided&&!matchesMetaProfile(file))) throw new Error('El motor o los pesos locales dejaron de estar disponibles.');
    setDeadline(startupTimeoutMs,'El modelo no terminó de verificarse a tiempo.');
    await verifyPinnedFile(file,model,localAbort.signal);
    const port=await ephemeralPort(), secret=randomBytes(32).toString('hex');
    if(localAbort.signal.aborted) throw abortError(localAbort.signal);
    const base='http://127.0.0.1:'+port, headers={Authorization:'Bearer '+secret};
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^LLAMA_(?:ARG_|API_KEY)/i.test(k)));
    child=spawn(exe,['--model',file,'--host','127.0.0.1','--port',String(port),'--api-key',secret,
      '--alias',modelId,'--ctx-size',String(contextSize),'--n-gpu-layers','0','--threads',String(workers),
      '--parallel','1','--batch-size','512','--ubatch-size','128','--jinja','--no-webui'],{shell:false,stdio:['ignore','ignore','ignore'],env,windowsHide:true,cwd:dirname(exe)});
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
