import {connectModelEngine,disconnectModelEngine,engineConnected,refreshModelEngine,localModelStatus,installLocalModel,generateLocalImage,prepareVoiceWav,transcribeLocalAudio,prepareAnalysisImage,analyzeLocalImage} from "./local-model-client.mjs?v=21";
const make=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!==undefined)e.textContent=txt;return e;};
const button=(text,cb,cls="screen-button")=>{const b=make("button",cls,text);b.type="button";b.onclick=cb;return b;};
const desc=text=>make("p","screen-copy",text);
function guide(){const a=make("a","screen-outline","Guía de instalación inicial del motor");a.href="https://github.com/Josxe155/Nexus-AI/blob/main/local-models/README.md";a.target="_blank";a.rel="noopener noreferrer";return a;}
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
 let installation=null,disposed=false;
 const installs=make("div","screen-card");
 const progress=make("p","screen-copy","");progress.setAttribute("role","status");
 const cancel=button("Cancelar descarga",()=>installation?.abort());cancel.hidden=true;
 const license=make("label","screen-copy"),check=make("input");check.type="checkbox";
 const licenseLink=make("a",""," licencia CreativeML Open RAIL-M");licenseLink.href="https://huggingface.co/second-state/stable-diffusion-v1-5-GGUF";licenseLink.target="_blank";licenseLink.rel="noopener noreferrer";
 license.append(check,document.createTextNode(" Acepto la"),licenseLink,document.createTextNode(" para instalar el generador de imágenes."));
 const choices=[["nexus-6-1","Nexus 6.1","2,50 GB"],["galact-1-2-pro","Galact 1.2 Pro","4,68 GB"],["nexus-astrion","Nexus Astrion","5,68 GB"],["nexus-vision-pro","Nexus Vision Pro","1,57 GB"],["nexus-live-whisper","Nexus Live · Whisper","539 MB"]];
 const buttons=[];
 for(const [id,name,size] of choices){
  const action=button(localModelStatus(id)?name+" · Instalado":"Instalar "+name+" · "+size,async()=>{
   if(disposed||installation)return;
   if(!engineConnected()){progress.textContent="Primero conecta el motor local con su clave.";input.focus();return;}
   if(id==="nexus-vision-pro"&&!check.checked){progress.textContent="Lee y acepta la licencia del modelo de imágenes.";check.focus();return;}
   const c=installation=new AbortController();for(const b of buttons)b.disabled=true;cancel.hidden=false;connect.disabled=true;update.disabled=true;disconnect.disabled=true;
   progress.textContent="Iniciando instalación de "+name+"…";
   try{
    await installLocalModel({model:id,acceptLicense:id==="nexus-vision-pro"&&check.checked,signal:c.signal,onStatus:text=>{if(!disposed)progress.textContent=name+" · "+text;}});
    if(disposed||c.signal.aborted)return;
    await refreshModelEngine(c.signal);
    progress.textContent=localModelStatus(id)?name+" instalado y disponible.":"Pesos verificados. Falta configurar el ejecutable compatible con el dispositivo.";
    if(localModelStatus(id))action.textContent=name+" · Instalado";
   }catch(e){if(!disposed)progress.textContent=c.signal.aborted?"Descarga cancelada.":e.message;}
   finally{if(installation===c)installation=null;for(const b of buttons)b.disabled=localModelStatus(b.dataset.installModel);cancel.hidden=true;connect.disabled=false;update.disabled=false;disconnect.disabled=false;}
  },"screen-outline");
  action.dataset.installModel=id;action.disabled=localModelStatus(id);buttons.push(action);installs.append(action);
 }
 installs.prepend(make("h3","settings-section-title","Instalar modelos en Nexus"),desc("Descarga los pesos directamente desde aquí una vez conectado el motor local. Ocupan espacio en este dispositivo."),license);
 installs.append(cancel,progress);
 box.append(desc("Instala el motor CPU una sola vez, empareja la página y descarga los modelos desde Nexus. No se descargan automáticamente ni se usa una API remota. La clave solo vive en esta página."),guide(),input,connect,update,disconnect,status,installs);return {element:box,status,dispose:()=>{disposed=true;installation?.abort();}};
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

export function createAnalysisPanel({onUse=()=>{},canUse=()=>true}={}){
 const body=make("div","screen-stack"),status=make("p","screen-copy","");status.setAttribute("role","status");
 const file=make("input","screen-input");file.type="file";file.accept="image/png,image/jpeg,image/webp";file.setAttribute("aria-label","Imagen para Astrion");
 const prompt=make("textarea","code-editor");prompt.maxLength=800;prompt.value="Describe esta imagen en español.";prompt.setAttribute("aria-label","Pregunta sobre la imagen");
 const output=make("pre","screen-copy");output.style.whiteSpace="pre-wrap";output.style.overflowWrap="anywhere";
 let task=null,disposed=false,answer="";
 const stop=button("Detener",()=>task?.abort());stop.hidden=true;
 const run=button("Analizar con Astrion",async()=>{
  if(task||disposed)return;
  if(!localModelStatus("nexus-astrion-vision")){status.textContent="Conecta el motor e instala los pesos de Astrion y el proyector visual.";return;}
  if(!canUse()){status.textContent="Espera a que termine la otra tarea.";return;}
  if(!file.files?.[0]||!prompt.value.trim()){status.textContent="Selecciona una imagen y escribe tu pregunta.";return;}
  const c=task=new AbortController();answer="";output.textContent="";status.textContent="Preparando la imagen localmente…";run.disabled=true;stop.hidden=false;
  try{
   const image=await prepareAnalysisImage(file.files[0]);if(c.signal.aborted||disposed)return;
   answer=await analyzeLocalImage({prompt:prompt.value.trim(),image,signal:c.signal,onToken:text=>{if(!disposed&&!c.signal.aborted)output.textContent=text;},onStatus:text=>{if(!disposed)status.textContent=text;}});
   if(!disposed){output.textContent=answer;status.textContent="Análisis completado.";}
  }catch(e){if(!disposed)status.textContent=c.signal.aborted?"Análisis detenido.":e.message;}
  finally{if(task===c)task=null;run.disabled=false;stop.hidden=true;}
 },"screen-primary");
 body.append(desc("Visión experimental: el proyector de Qwen3.5-9B no pudo cargar en la prueba CPU. Se mantiene desactivado por defecto. Consulta la guía para pruebas en equipos con más memoria."),guide());
 if(!engineConnected())body.append(createEnginePanel().element);
 body.append(file,prompt,run,stop,status,output,button("Usar análisis en el chat",()=>{if(answer&&!disposed)onUse(answer);}));
 return {element:body,dispose:()=>{disposed=true;task?.abort();}};
}
