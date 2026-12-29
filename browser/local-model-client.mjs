// Pair a user-started loopback model engine. No credentials are sent to Firebase,
// stored in localStorage/Firestore, or used for external inference.
const BASE="http://127.0.0.1:8766";
let pairingKey="",cache=[];
export const disconnectModelEngine=()=>{pairingKey="";cache=[];};
export const localModelStatus=id=>cache.find(m=>m.id===id)?.available===true;
export const engineConnected=()=>!!pairingKey;
function localURL(path){return BASE+path;}
async function req(path,{key=pairingKey,method="GET",body,type="application/json",signal}={}){
 if(!key)throw Error("Conecta el motor local en Seleccionar modelo.");
 let r;try{r=await fetch(localURL(path),{method,headers:{Authorization:"Bearer "+key,...(body?{"Content-Type":type}:{})},body,signal,redirect:"error",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});}
 catch(error){if(signal?.aborted)throw error;throw Error("No hay conexión con el motor local. Comprueba que esté activo y permite el acceso a la red local si tu navegador lo solicita.");}
 if(!r.ok){let error;try{error=(await r.json()).error;}catch{}if(r.status===401)disconnectModelEngine();throw Error(error||"No se pudo completar la solicitud local.");}
 return r;
}
export async function connectModelEngine(key,signal){
 if(typeof key!=="string"||!/^[-_A-Za-z0-9]{32,120}$/.test(key.trim()))throw Error("Introduce la clave de emparejamiento de la terminal.");
 const r=await req("/v1/models",{key:key.trim(),signal}),data=await r.json();
 if(data.runtime!=="nexus-local-models"||!Array.isArray(data.data))throw Error("No se reconoció el motor Nexus.");
 cache=data.data.map(m=>({id:String(m.id),available:m.available===true}));pairingKey=key.trim();return cache;
}
export async function refreshModelEngine(signal){
 if(!pairingKey)return [];
 const r=await req("/v1/models",{signal}),d=await r.json();
 if(d.runtime!=="nexus-local-models"||!Array.isArray(d.data))throw Error("Motor no reconocido.");
 cache=d.data.map(m=>({id:String(m.id),available:m.available===true}));return cache;
}
async function generateStream(path,data,{signal,onToken=()=>{},onStatus=()=>{}}={}){
 if(!pairingKey)throw Error("Conecta el motor local en Seleccionar modelo.");
 const r=await req(path,{method:"POST",body:JSON.stringify(data),signal});
 if(!r.body)throw Error("No se recibió una respuesta del motor.");
 const reader=r.body.getReader(),decoder=new TextDecoder();let remainder="",answer="",complete=false;
 const line=s=>{if(!s.trim())return;const e=JSON.parse(s);if(e.type==="token")onToken(String(e.text||""));else if(e.type==="status")onStatus(String(e.text||""));else if(e.type==="error")throw Error(String(e.text||"Error del modelo."));else if(e.type==="done"){complete=true;answer=String(e.answer||"");}};
 try{
  while(true){const {value,done}=await reader.read();if(done)break;remainder+=decoder.decode(value,{stream:true});if(remainder.length>100000)throw Error("Respuesta del motor demasiado larga.");const lines=remainder.split("\n");remainder=lines.pop();for(const l of lines)line(l);}
  remainder+=decoder.decode();if(remainder.trim())line(remainder);if(!complete)throw Error("La conexión con el motor se interrumpió.");
  return answer;
 }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
}
export function installLocalModel({model,acceptLicense,signal,onStatus}){return generateStream("/v1/install",{model,acceptLicense},{signal,onStatus});}
export function generateLocalText({model,messages,signal,onToken,onStatus}){return generateStream("/v1/chat",{model,messages},{signal,onToken,onStatus});}
export function analyzeLocalImage({prompt,image,signal,onToken,onStatus}){return generateStream("/v1/analyze-image",{prompt,image},{signal,onToken,onStatus});}
export async function prepareAnalysisImage(file){
 if(!file||file.size>12*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Elige una imagen PNG, JPEG o WebP de hasta 12 MB.");
 const bitmap=await createImageBitmap(file);
 try{
  const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext("2d",{alpha:false});ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const url=canvas.toDataURL("image/png");const value=url.split(",")[1];if(!value||value.length>2_000_000)throw Error("La imagen sigue siendo demasiado grande.");return value;
 }finally{bitmap.close();}
}
export async function generateLocalImage(prompt,signal){
 const r=await req("/v1/image",{method:"POST",body:JSON.stringify({prompt}),signal});const data=await r.json();
 if(typeof data.image!=="string"||data.mimeType!=="image/png"||data.image.length>12000000)throw Error("Imagen inválida.");
 const raw=atob(data.image);const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));if(bytes[0]!==137||bytes[1]!==80||bytes[2]!==78||bytes[3]!==71)throw Error("El resultado no es una imagen PNG.");
 return {blob:new Blob([bytes],{type:"image/png"}),seed:data.seed,width:data.width,height:data.height};
}
export async function transcribeLocalAudio(wav,signal){
 const r=await req("/v1/voice",{method:"POST",body:wav,type:"audio/wav",signal});const data=await r.json();return String(data.text||"");
}
export async function prepareVoiceWav(file){
 if(!file||file.size>12*1024*1024)throw Error("Elige un archivo de audio de hasta 12 MB.");
 const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio||!globalThis.OfflineAudioContext)throw Error("Este navegador no admite decodificación local de audio.");
 const ac=new Audio();let audio;
 try{audio=await ac.decodeAudioData(await file.arrayBuffer());}finally{try{await ac.close();}catch{}}
 if(!audio.duration||audio.duration>90)throw Error("Selecciona un fragmento de hasta 90 segundos.");
 const offline=new OfflineAudioContext(1,Math.ceil(audio.duration*16000),16000),source=offline.createBufferSource();source.buffer=audio;source.connect(offline.destination);source.start(0);
 const samples=(await offline.startRendering()).getChannelData(0);const wav=new ArrayBuffer(44+samples.length*2),d=new DataView(wav);
 const str=(p,s)=>{for(let i=0;i<s.length;i++)d.setUint8(p+i,s.charCodeAt(i));};
 str(0,"RIFF");d.setUint32(4,wav.byteLength-8,true);str(8,"WAVE");str(12,"fmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);str(36,"data");d.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const v=Math.max(-1,Math.min(1,samples[i]));d.setInt16(44+i*2,Math.round(v*(v<0?32768:32767)),true);}
 return new Blob([wav],{type:"audio/wav"});
}
