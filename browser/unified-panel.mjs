import {UNIFIED} from "./unified-config.mjs";
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x;};
export function createUnifiedPanel({install,readiness,analyze,isBusy=()=>false}={}){
 const section=el("section","","screen-stack"),card=el("div","","screen-card"),state=el("p",readiness?.()||"Preparando Nexus.","screen-copy");
 state.setAttribute("role","status");const refresh=el("button","Preparar / reintentar Nexus","screen-primary");refresh.type="button";refresh.onclick=()=>{install?.();state.textContent="Iniciando preparación. Puedes ver el progreso en el chat.";};
 const source=el("a","Información del modelo base","screen-outline");source.href="https://huggingface.co/Qwen/Qwen3.5-4B";source.target="_blank";source.rel="noopener noreferrer";
 card.append(el("h3","Modelo unificado"),el("p","Una inteligencia para conversación, programación y análisis de imágenes. Modelo multimodal preentrenado, aproximadamente 4.660 millones de parámetros.","screen-copy"),el("p","Descarga inicial de 3,41 GB. El modelo se conserva en el almacenamiento privado del navegador y se prepara automáticamente en futuras visitas. No necesitas instalar un programa.","screen-copy"),state,refresh,source);
 section.append(card);
 if(analyze){
  const vision=el("div","","screen-card"),file=el("input","","screen-input");file.type="file";file.accept="image/png,image/jpeg,image/webp";file.setAttribute("aria-label","Imagen para Nexus AI");
  const question=el("textarea","","code-editor");question.value="Describe esta imagen en español.";question.maxLength=800;question.setAttribute("aria-label","Pregunta sobre la imagen");
  const run=el("button","Analizar imagen","screen-primary");run.type="button";run.onclick=async()=>{if(isBusy())return;if(!file.files?.[0]||!question.value.trim()){state.textContent="Selecciona una imagen y escribe una pregunta.";return;}await analyze(file.files[0],question.value.trim());};
  vision.append(el("h3","Analizar imagen"),file,question,run);section.append(vision);
 }
 return section;
}
