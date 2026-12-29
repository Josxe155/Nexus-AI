// Own checkpoints and explicit third-party pretrained model profiles.
// Advanced models require a paired local engine; never download or substitute silently.
export const MODEL_CATALOG=Object.freeze([
 Object.freeze({id:"nexus-mini",name:"Nexus Mini",shortName:"Mini",kind:"model",available:true,
  note:"Modelo propio · experimental",description:"203.968 parámetros, entrenado desde cero. Procesamiento local en CPU; contexto y conocimientos limitados.",
  engine:"nexus-mini",sample:false,revision:"0.1.0-experimental",parameters:203968}),
 Object.freeze({id:"nexus-creative",name:"Nexus Mini · Creativo",shortName:"Creativo",kind:"mode",available:true,
  note:"Modo de generación · mismo modelo",description:"Usa el mismo modelo Nexus Mini con muestreo de tokens; las respuestas pueden variar y no son necesariamente más exactas.",
  engine:"nexus-mini",sample:true,revision:"0.1.0-experimental",parameters:203968}),
 Object.freeze({id:"nexus-codex",name:"Nexus Codex",shortName:"Codex",kind:"tool",available:true,
  note:"Herramientas de programación",description:"Abre el editor local de JavaScript, JSON y HTML. Galact 1.2 Pro se selecciona por separado."}),
 Object.freeze({id:"nexus-vision-mini",name:"Nexus Vision Mini",shortName:"Vision",kind:"visual",available:true,
  note:"Modelo visual propio · experimental",description:"145.472 parámetros aprendidos desde cero. Genera píxeles de cuatro familias de imágenes, no texto libre ni fotografías."}),
 Object.freeze({id:"nexus-6-1",name:"Nexus 6.1",shortName:"6.1",kind:"external",available:true,engine:"local-model",sample:false,parameters:4000000000,
  note:"Qwen3-4B-Instruct-2507 · Apache-2.0",description:"Modelo preentrenado de terceros para conversación, escritura y razonamiento general. Requiere motor local y pesos GGUF (~2,5 GB)."}),
 Object.freeze({id:"galact-1-2-pro",name:"Galact 1.2 Pro",shortName:"Galact",kind:"external",available:true,engine:"local-model",sample:false,parameters:7610000000,
  note:"Qwen2.5-Coder-7B-Instruct · Apache-2.0",description:"Modelo preentrenado de terceros para programación y explicación de código. Requiere motor local y pesos (~4,7 GB)."}),
 Object.freeze({id:"nexus-astrion",name:"Nexus Astrion",shortName:"Astrion",kind:"external",available:true,engine:"local-model",sample:false,parameters:9653104368,
  note:"Qwen3.5-9B · Apache-2.0",description:"Modelo general multimodal preentrenado: conversación, razonamiento, idiomas y código. Requiere motor local y pesos GGUF (~5,68 GB); el modelo base incluye componente visual."}),
 Object.freeze({id:"nexus-astrion-vision",name:"Nexus Astrion · Visión",shortName:"Astrion Visión",kind:"external-analysis",available:true,
  note:"Visión experimental · todavía no validada en CPU",description:"El proyector opcional (918 MB) requiere más RAM; la prueba real no pudo cargarlo. Desactivado por defecto."}),
 Object.freeze({id:"nexus-vision-pro",name:"Nexus Vision Pro",shortName:"Vision Pro",kind:"external-image",available:true,
  note:"Stable Diffusion · generación desde texto",description:"Modelo de difusión preentrenado de terceros. Requiere pesos y motor local instalados."}),
 Object.freeze({id:"nexus-live-whisper",name:"Nexus Live · Whisper",shortName:"Whisper",kind:"external-voice",available:true,
  note:"Whisper Medium · transcripción multilingüe",description:"Modelo preentrenado de OpenAI, ejecutado localmente. Transcribe archivos de audio y permite usar el resultado en el chat."})
]);
export const DEFAULT_MODEL_ID="nexus-mini";
export function lookupModel(id){return MODEL_CATALOG.find(entry=>entry.id===id)||null;}
export function selectableModel(id){const entry=lookupModel(id);return !!(entry?.available&&(entry.kind==="model"||entry.kind==="mode"||entry.kind==="external"));}
export function resolveModel(id){
 const entry=selectableModel(id)?lookupModel(id):lookupModel(DEFAULT_MODEL_ID);
 return entry;
}
export function generationOptions(id,{regenerate=false}={}){
 // Mini already samples once as a fallback on empty greedy outputs; the creative
 // mode requests sampled decoding from the beginning, not a different checkpoint.
 const entry=resolveModel(id);return {engine:entry.engine,sample:entry.sample||!!regenerate};
}
export function modelDisplayName(id){return resolveModel(id).name;}
export function createModelSelector({selected=DEFAULT_MODEL_ID,onSelect=()=>{},onCodex=()=>{},onVision=()=>{},onAdvancedImage=()=>{},onAdvancedVoice=()=>{},onAdvancedAnalysis=()=>{},isInstalled=()=>false,document:doc=globalThis.document}={}){
 const active=resolveModel(selected);
 const create=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const root=create("section","model-catalog screen-stack");root.setAttribute("aria-label","Modelos y herramientas");
 const intro=create("p","screen-copy","Selecciona el motor. Los modelos externos requieren una instalación local y emparejamiento explícito; Nexus Mini sigue funcionando sin ella.");
 root.append(intro);
 for(const [title,entries] of [
  ["Modelos propios",MODEL_CATALOG.filter(e=>e.kind==="model"||e.kind==="mode")],
  ["Modelos preentrenados",MODEL_CATALOG.filter(e=>e.kind==="external"&&e.id!=="galact-1-2-pro")],
  ["Programación",MODEL_CATALOG.filter(e=>e.kind==="tool"||e.id==="galact-1-2-pro")],
  ["Imágenes",MODEL_CATALOG.filter(e=>e.kind==="visual"||e.kind==="external-image"||e.kind==="external-analysis")],
  ["Voz",MODEL_CATALOG.filter(e=>e.kind==="external-voice")]
 ]){
  const group=create("section","settings-section");group.append(create("h3","settings-section-title",title));
  const card=create("div","screen-card");
  for(const entry of entries){
   const clickable=(entry.kind==="tool"||entry.kind==="visual"||entry.kind==="external-image"||entry.kind==="external-voice"||entry.kind==="external-analysis")||selectableModel(entry.id);
   const row=create(clickable?"button":"div","screen-row model-catalog-row");
   row.dataset.model=entry.id;
   if(clickable)row.type="button";else row.setAttribute("aria-disabled","true");
   if(selectableModel(entry.id))row.setAttribute("aria-pressed",String(entry.id===active.id));
   const label=create("div","row-label");
   label.append(create("span","",entry.name),create("small","",entry.note),create("small","",entry.description));
   if(entry.kind.startsWith("external"))label.append(create("small","",isInstalled(entry.id)?"Instalado en el motor local":"Requiere instalación y motor local conectado"));
   row.append(label);
   if(selectableModel(entry.id)){
    if(entry.id===active.id){const mark=create("span","screen-chevron","✓");mark.setAttribute("aria-label","Seleccionado");row.append(mark);}
    row.addEventListener("click",()=>onSelect(entry.id,entry));
   }else if(entry.kind==="tool"||entry.kind==="visual"||entry.kind==="external-image"||entry.kind==="external-voice"||entry.kind==="external-analysis"){
    row.append(create("span","screen-chevron","›"));row.addEventListener("click",entry.kind==="external-image"?onAdvancedImage:entry.kind==="external-analysis"?onAdvancedAnalysis:entry.kind==="external-voice"?onAdvancedVoice:entry.kind==="visual"?onVision:onCodex);
   }
   card.append(row);
  }
  group.append(card);root.append(group);
 }
 root.append(create("p","screen-copy","Los nombres Nexus identifican perfiles de la aplicación. Los modelos externos conservan su procedencia y licencias; no son pesos entrenados por Nexus."));
 return root;
}
