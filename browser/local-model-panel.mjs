import {connectModelEngine,disconnectModelEngine,engineConnected,refreshModelEngine,localModelStatus,generateLocalImage,prepareVoiceWav,transcribeLocalAudio} from "./local-model-client.mjs?v=20";
const make=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!==undefined)e.textContent=txt;return e;};
const button=(text,cb,cls="screen-button")=>{const b=make("button",cls,text);b.type="button";b.onclick=cb;return b;};
const desc=text=>make("p","screen-copy",text);
function guide(){const a=make("a","screen-outline","Instalar los modelos y el motor local");a.href="https://github.com/Josxe155/Nexus-AI/blob/main/local-models/README.md";a.target="_blank";a.rel="noopener noreferrer";return a;}
export function createEnginePanel({onRefresh=()=>{}}={}){
 const box=make("div","screen-card"),status=make("p","screen-copy",engineConnected()?"Motor conectado a este navegador.":"Motor local no conectado.");status.setAttribute("role","status");
 const input=make("input","screen-input");input.type="password";input.autocomplete="off";input.placeholder="Clave de emparejamiento del motor";input.setAttribute("aria-label","Clave del motor local");
 const connect=button("Conectar motor local",async()=>{
  connect.disabled=true;status.textContent="Comprobando conexión…";
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),10000);
  try{let list=await connectModelEngine(input.value,c.signal);input.value="";status.textContent="Conectado · "+list.filter(m=>m.available).length+" modelos instalados.";onRefresh(list);}
  catch(e){status.textContent=e.name==="AbortError"?"El motor no respondió.":e.message;}
  finally{clearTimeout(timer);connect.disabled=false;}
 },"screen-primary");
 const update=button("Actualizar modelos instalados",async()=>{
  try{const list=await refreshModelEngine(AbortSignal.timeout(10000));status.textContent=engineConnected()?"Conectado · "+list.filter(m=>m.available).length+" modelos instalados.":"Motor no conectado.";onRefresh(list);}catch(e){status.textContent=e.message;}
 });
 const disconnect=button("Desconectar motor",()=>{disconnectModelEngine();status.textContent="Motor desconectado. No se cambió tu cuenta de Firebase.";onRefresh([]);});
 box.append(desc("Modelos grandes preentrenados: descarga los pesos en tu equipo, ejecuta el motor CPU y empareja la página. No se descargan automáticamente ni se usa una API remota. La clave solo vive en esta página."),guide(),input,connect,update,disconnect,status);return {element:box,status};
}
export function createAdvancedModelPanel(kind,{onUse=()=>{},canUse=()=>true}={}){
 const body=make("div","screen-stack"),info=make("div","screen-card"),status=make("p","screen-copy","");status.setAttribute("role","status");const model=kind==="image"?"nexus-vision-pro":"nexus-live-whisper";
 const label=kind==="image"?"Nexus Vision Pro · Stable Diffusion":"Nexus Live · Whisper Medium";
 const available=()=>localModelStatus(model);
 info.append(desc(label+" · Modelo preentrenado de terceros, ejecutado en CPU por el motor local."),desc(kind==="image"?"Generación de 512 × 512 píxeles, 20 pasos; puede tardar varios minutos.":"Audio de hasta 90 segundos. El motor detecta el idioma automáticamente."),desc("Debe estar instalado. Las imágenes y el audio se procesan en tu equipo; no se envían a servicios de IA."),guide());
 if(!engineConnected())info.append(createEnginePanel().element);
 let controller=null,disposed=false,url=null,result="";
 const output=make("div","screen-card"),pre=make("pre","screen-copy");pre.style.whiteSpace="pre-wrap";pre.style.overflowWrap="anywhere";
 const cancel=button("Detener",()=>controller?.abort());cancel.hidden=true;const img=make("img","");img.alt="Imagen generada";img.style.maxWidth="100%";img.hidden=true;const download=make("a","screen-primary","Descargar PNG");download.hidden=true;download.download="Nexus-Vision-Pro.png";
 const prompt=make("textarea","code-editor");prompt.maxLength=800;prompt.placeholder="Describe la imagen que quieres crear…";prompt.setAttribute("aria-label","Descripción de imagen");
 const file=make("input","screen-input");file.type="file";file.accept="audio/*";file.setAttribute("aria-label","Archivo de audio");
 const run=button(kind==="image"?"Generar con Stable Diffusion":"Transcribir con Whisper",async()=>{
  if(disposed||controller)return;
  if(!available()){status.textContent="Conecta el motor e instala este modelo desde Seleccionar modelo.";return;}
  if(!canUse()){status.textContent="Espera a que termine la otra generación.";return;}
  if(kind==="image"&&!prompt.value.trim()||kind==="voice"&&!file.files?.[0]){status.textContent=kind==="image"?"Describe la imagen.":"Selecciona un archivo.";return;}
  const c=controller=new AbortController();cancel.hidden=false;run.disabled=true;status.textContent="Procesando en CPU local. Puede tardar varios minutos.";pre.textContent="";result="";
  try{
   if(kind==="image"){
    const data=await generateLocalImage(prompt.value,c.signal);if(disposed||c.signal.aborted)return;
    if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(data.blob);img.src=url;img.hidden=false;download.href=url;download.hidden=false;status.textContent="Imagen generada · "+data.width+" × "+data.height+" · semilla "+data.seed;
   }else{
    const wav=await prepareVoiceWav(file.files[0]);if(c.signal.aborted||disposed)return;
    result=await transcribeLocalAudio(wav,c.signal);if(disposed||c.signal.aborted)return;
    pre.textContent=result||"No se detectó voz.";status.textContent="Transcripción terminada.";
   }
  }catch(e){if(!disposed)status.textContent=c.signal.aborted?"Tarea detenida.":e.message;}
  finally{if(controller===c)controller=null;cancel.hidden=true;run.disabled=false;}
 },"screen-primary");
 body.append(info,kind==="image"?prompt:file,run,cancel,status);
 if(kind==="image")output.append(img,download);else output.append(pre,button("Usar transcripción en el chat",()=>{if(result)onUse(result);}));
 body.append(output);
 return {element:body,dispose:()=>{disposed=true;controller?.abort();if(url)URL.revokeObjectURL(url);}};
}
