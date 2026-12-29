// Truthful catalog: distinguish trained checkpoints, decoding modes, and planned products.
// Never select a future checkpoint or implicitly download an external model.
export const MODEL_CATALOG=Object.freeze([
 Object.freeze({id:"nexus-mini",name:"Nexus Mini",shortName:"Mini",kind:"model",available:true,
  note:"Modelo propio · experimental",description:"203.968 parámetros, entrenado desde cero. Procesamiento local en CPU; contexto y conocimientos limitados.",
  engine:"nexus-mini",sample:false,revision:"0.1.0-experimental",parameters:203968}),
 Object.freeze({id:"nexus-creative",name:"Nexus Mini · Creativo",shortName:"Creativo",kind:"mode",available:true,
  note:"Modo de generación · mismo modelo",description:"Usa el mismo modelo Nexus Mini con muestreo de tokens; las respuestas pueden variar y no son necesariamente más exactas.",
  engine:"nexus-mini",sample:true,revision:"0.1.0-experimental",parameters:203968}),
 Object.freeze({id:"nexus-codex",name:"Nexus Codex",shortName:"Codex",kind:"tool",available:true,
  note:"Herramientas de programación · no es un modelo",description:"Abre el editor local de JavaScript, JSON y HTML. No dispone todavía de un modelo de código avanzado."}),
 Object.freeze({id:"nexus-vision-mini",name:"Nexus Vision Mini",shortName:"Vision",kind:"visual",available:true,
  note:"Modelo visual propio · experimental",description:"145.472 parámetros aprendidos desde cero. Genera píxeles de cuatro familias de imágenes, no texto libre ni fotografías."}),
 Object.freeze({id:"nexus-6-1",name:"Nexus 6.1",shortName:"6.1",kind:"planned",available:false,
  note:"No disponible · objetivo futuro",description:"Proyecto de modelo general de mayor capacidad. Los pilotos de entrenamiento desde cero todavía no superan las pruebas de publicación."}),
 Object.freeze({id:"galact-1-2-pro",name:"Galact 1.2 Pro",shortName:"Galact",kind:"planned",available:false,
  note:"No disponible · objetivo futuro",description:"Proyecto de un modelo propio especializado en programación. Aún no hay pesos evaluados y publicados."})
]);
export const DEFAULT_MODEL_ID="nexus-mini";
export function lookupModel(id){return MODEL_CATALOG.find(entry=>entry.id===id)||null;}
export function selectableModel(id){const entry=lookupModel(id);return !!(entry?.available&&(entry.kind==="model"||entry.kind==="mode"));}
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
export function createModelSelector({selected=DEFAULT_MODEL_ID,onSelect=()=>{},onCodex=()=>{},onVision=()=>{},document:doc=globalThis.document}={}){
 const active=resolveModel(selected);
 const create=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const root=create("section","model-catalog screen-stack");root.setAttribute("aria-label","Modelos y herramientas");
 const intro=create("p","screen-copy","Elige el motor de chat o uno de sus modos. Los proyectos futuros no pueden seleccionarse hasta que sus pesos estén entrenados y evaluados.");
 root.append(intro);
 for(const [title,entries] of [
  ["Disponibles",MODEL_CATALOG.filter(e=>e.kind==="model"||e.kind==="mode")],
  ["Programación",MODEL_CATALOG.filter(e=>e.kind==="tool"||e.id==="galact-1-2-pro")],
  ["Imágenes",MODEL_CATALOG.filter(e=>e.kind==="visual")],
  ["En investigación",MODEL_CATALOG.filter(e=>e.kind==="planned"&&e.id!=="galact-1-2-pro")]
 ]){
  const group=create("section","settings-section");group.append(create("h3","settings-section-title",title));
  const card=create("div","screen-card");
  for(const entry of entries){
   const clickable=(entry.kind==="tool"||entry.kind==="visual")||selectableModel(entry.id);
   const row=create(clickable?"button":"div","screen-row model-catalog-row");
   row.dataset.model=entry.id;
   if(clickable)row.type="button";else row.setAttribute("aria-disabled","true");
   if(selectableModel(entry.id))row.setAttribute("aria-pressed",String(entry.id===active.id));
   const label=create("div","row-label");
   label.append(create("span","",entry.name),create("small","",entry.note),create("small","",entry.description));
   row.append(label);
   if(selectableModel(entry.id)){
    if(entry.id===active.id){const mark=create("span","screen-chevron","✓");mark.setAttribute("aria-label","Seleccionado");row.append(mark);}
    row.addEventListener("click",()=>onSelect(entry.id,entry));
   }else if(entry.kind==="tool"||entry.kind==="visual"){
    row.append(create("span","screen-chevron","›"));row.addEventListener("click",entry.kind==="visual"?onVision:onCodex);
   }
   card.append(row);
  }
  group.append(card);root.append(group);
 }
 root.append(create("p","screen-copy","Los modelos externos, incluido Meta/Llama, no están conectados. Nexus utiliza exclusivamente sus propios pesos."));
 return root;
}
