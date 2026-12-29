import {UNIFIED,modelSource} from "./unified-config.mjs";
let model,loading=false,current=null,loadingAbort=null;
const notify=(type,data={})=>postMessage({type,...data});
const quiet={debug:()=>{},log:()=>{},warn:()=>{},error:()=>{}};
const textOnly=(v,max=4000)=>String(v??"").replace(/<\|(?:im_start|im_end|vision_start|vision_end|image_pad)\|>/g,"").slice(0,max);
async function load(){
 if(loading||model)return;loading=true;loadingAbort=new AbortController();
 try{
  const {Wllama}=await import("./vendor/wllama.min.mjs");
  model=new Wllama({default:new URL("./vendor/wllama.wasm",import.meta.url).href},{suppressNativeLog:true,logger:quiet,parallelDownloads:1,allowOffline:true});
  model.setCompat({wasm:new URL("./vendor/wllama-compat.wasm",import.meta.url).href});
  const source=modelSource();
  const params={n_ctx:1024,n_batch:64,n_ubatch:32,n_threads:globalThis.crossOriginIsolated?Math.min(2,navigator.hardwareConcurrency||1):1,n_gpu_layers:0,mmproj_offload:false,reasoning:false,image_min_tokens:64,image_max_tokens:256,warmup:false,log_level:4};
  await model.loadModelFromUrl(source,{...params,connections:2,signal:loadingAbort.signal,progressCallback:({loaded,total})=>notify("progress",{loaded,total})});
  notify("ready",{device:"wasm",parameters:UNIFIED.parameters});
 }catch(error){try{await model?.exit();}catch{}model=null;notify("error",{error:"No se pudo preparar Nexus en este dispositivo. Comprueba memoria, almacenamiento y compatibilidad.",detail:String(error?.message||error).slice(0,300)});}
 finally{loading=false;loadingAbort=null;}
}
async function ask(data){
 if(!model?.isModelLoaded()||current)return;
 const id=data.id,ab=new AbortController();current=ab;
 let answer="";
 try{
  const roles=[],history=Array.isArray(data.history)?data.history.slice(-6):[];
  let budget=1600;
  for(let i=history.length-2;i>=0;i-=2){
   const a=history[i],b=history[i+1];if(a?.role!=="user"||b?.role!=="assistant")continue;
   const x=textOnly(a.content,700),y=textOnly(b.content,700);if(x.length+y.length>budget)break;budget-=x.length+y.length;
   roles.unshift({role:"user",content:x},{role:"assistant",content:y});
  }
  if(String(data.message??"").length>1800)throw Error("La pregunta supera el contexto local. Divídela en mensajes más cortos.");
  const question=textOnly(data.message,1800);
  if(!question.trim())throw Error("Pregunta vacía.");
  const userContent=data.image instanceof Blob?[{type:"image",data:await data.image.arrayBuffer()},{type:"text",text:question}]:question;
  const messages=[{role:"system",content:"Eres Nexus AI, un asistente útil. Responde en el idioma del usuario. Si no sabes algo, dilo; no inventes acciones ni accesos."},...roles,{role:"user",content:userContent}];
  const stream=await model.createChatCompletion({messages,stream:true,max_tokens:128,temperature:data.sample?0.5:0.2,chat_template_kwargs:{enable_thinking:false},abortSignal:ab.signal});
  for await(const chunk of stream){const token=chunk.choices?.[0]?.delta?.content;if(typeof token==="string"){answer+=token;notify("token",{id,value:answer});}}
  notify("done",{id,answer:answer.trim(),stopped:ab.signal.aborted});
 }catch(error){notify("done",{id,answer:answer.trim(),stopped:ab.signal.aborted,...(ab.signal.aborted?{}:{error:String(error?.message||error).slice(0,200)})});}
 finally{current=null;}
}
onmessage=({data})=>{
 if(data.type==="load")void load();
 else if(data.type==="ask")void ask(data);
 else if(data.type==="stop")current?.abort();
 else if(data.type==="cancel-load")loadingAbort?.abort();
};
