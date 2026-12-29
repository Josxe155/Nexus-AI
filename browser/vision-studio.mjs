// Separate learned visual model. Loads own weights only after a deliberate request.
import {loadVisionMini,VISION_CATEGORIES,VISION_PALETTES} from "./vision-mini.mjs?v=17";
const labelPalette={ember:"Fuego",ocean:"Océano",twilight:"Atardecer",forest:"Bosque",mono:"Monocromo"};
export function createVisionStudio(){
 const make=(t,cls,text)=>{let e=document.createElement(t);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 const root=make("section","vision-studio");root.setAttribute("aria-label","Nexus Vision Mini");
 const head=make("div","vision-head"),badge=make("span","vision-badge","Modelo propio · experimental");
 head.append(badge,make("h3","","Imagina en píxeles"),make("p","","Red neuronal entrenada desde cero. Crea ilustraciones de cuatro familias; resolución real de 32 × 32, ampliada para exportar."));
 const form=make("div","vision-controls");
 function select(title,items,initial){const box=make("label","vision-field",title),s=make("select");s.setAttribute("aria-label",title);for(const [v,t] of items){const o=make("option","",t);o.value=v;s.append(o);}s.value=initial;box.append(s);form.append(box);return s;}
 const category=select("Tipo de imagen",VISION_CATEGORIES.map(c=>[c.id,c.label]),"planeta");
 const palette=select("Paleta",Object.keys(VISION_PALETTES).map(k=>[k,labelPalette[k]||k]),"ember");
 const scale=select("Tamaño de exportación",[["256","256 × 256"],["512","512 × 512"],["1024","1024 × 1024"]],"512");
 const mode=select("Acabado",[["pixel","Píxel nítido"],["smooth","Suavizado"]],"pixel");
 const seedBox=make("label","vision-field","Semilla"),seed=make("input");seed.type="number";seed.inputMode="numeric";seed.min="0";seed.max="4294967295";seed.step="1";seed.setAttribute("aria-label","Semilla");const random=()=>crypto.getRandomValues(new Uint32Array(1))[0];seed.value=String(random());seedBox.append(seed);form.append(seedBox);
 const area=make("div","vision-preview"),canvas=make("canvas");canvas.hidden=true;canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Imagen generada por Nexus Vision Mini");const placeholder=make("div","vision-placeholder","Tu creación aparecerá aquí"),status=make("p","vision-status","");status.setAttribute("role","status");status.setAttribute("aria-live","polite");area.append(placeholder,canvas);
 const buttons=make("div","vision-actions");
 const button=(text,cls,fn)=>{const b=make("button",cls,text);b.type="button";b.onclick=fn;buttons.append(b);return b;};
 let current=false,busy=false;
 async function generate(changeSeed=false){
  if(busy)return;if(changeSeed)seed.value=String(random());
  const n=Number(seed.value);if(seed.value===""||!Number.isInteger(n)||n<0||n>4294967295){status.textContent="Introduce una semilla válida.";return;}
  const opts={category:category.value,palette:palette.value,size:Number(scale.value),smooth:mode.value==="smooth",seed:n};
  busy=true;generateBtn.disabled=variation.disabled=true;download.disabled=true;status.textContent="Cargando el modelo propio…";
  try{
   const model=await loadVisionMini();if(!root.isConnected||root.closest("dialog")?.open===false)return;
   status.textContent="Generando…";model.render(canvas,opts);canvas.hidden=false;placeholder.hidden=true;current=true;status.textContent="Imagen creada · 32 × 32 píxeles generados · exportación "+opts.size+" × "+opts.size;
  }catch(e){status.textContent=e.message||"No se pudo generar la imagen.";}
  finally{busy=false;generateBtn.disabled=variation.disabled=false;download.disabled=!current;}
 }
 const generateBtn=button("Generar imagen con IA","vision-primary",()=>void generate());
 const variation=button("Nueva variación","vision-secondary",()=>void generate(true));
 const download=button("Descargar PNG","vision-secondary",()=>{if(!current)return;canvas.toBlob(blob=>{if(!blob)return;const a=make("a"),url=URL.createObjectURL(blob);a.href=url;a.download="Nexus-Vision-Mini.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);},"image/png")});download.disabled=true;
 for(const control of [category,palette,scale,mode,seed])control.addEventListener("change",()=>{if(!canvas.hidden){current=false;download.disabled=true;status.textContent="Ajustes modificados. Genera otra imagen para aplicarlos.";}});
 root.append(head,form,area,buttons,status,make("p","vision-foot","No genera fotografías ni interpreta cualquier instrucción: usa categorías aprendidas. El color y la ampliación se aplican localmente después de la generación."));
 return root;
}
