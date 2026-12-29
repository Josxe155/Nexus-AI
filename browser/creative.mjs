// Local tools; no inference service, external model, or uploads.
const STOP=new Set(("a al algo algunas algunos ante antes como con contra cual cuando de del desde donde dos durante e el ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estado estan estas este esto estos fue fueron ha habia han hasta hay la las le les lo los mas me mi mientras mis mucho muy ni no nos o otra otro para pero poco por porque que quien se sea ser si sin sobre son su sus tambien te tiene todo todos tras tu tus un una unas uno unos y ya the an and are as at be by for from in is it of on or that this to was were with").split(/\s+/));
const normalize=s=>s.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu,"");
const words=s=>(normalize(s).match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>2&&!STOP.has(w));
export const SUMMARY_MAX=200000;
const splitSentences=text=>{
 const chunks=text.trim().replace(/\r\n?/g,"\n").split(/\n+/).map(x=>x.trim()).filter(Boolean), sentences=[];
 const segmenter=typeof Intl.Segmenter==="function"?new Intl.Segmenter("es",{granularity:"sentence"}):null;
 for(const chunk of chunks){
  const parts=segmenter?[...segmenter.segment(chunk)].map(p=>p.segment):chunk.match(/[^.!?]+[.!?]*|[.!?]+/g)||[chunk];
  for(const part of parts){const s=part.trim();if(s)sentences.push(s);}
 }
 return sentences;
};
const overlap=(a,b)=>{let common=0;for(const w of a)if(b.has(w))common++;return common/Math.max(1,Math.min(a.size,b.size));};
export function summarizeText(input,length="medium"){
 const text=String(input||"").trim();
 if(text.length>SUMMARY_MAX)throw Error("El texto supera los 200.000 caracteres.");
 if(!text)return {summary:"",selected:0,total:0,originalWords:0,summaryWords:0};
 const sentences=splitSentences(text);
 if(sentences.length>6000)throw Error("El texto tiene demasiadas frases. Divídelo en secciones más pequeñas.");
 // Ignore exact duplicated sentences, then rank by salient document terms.
 const seen=new Set(),units=[];
 for(let i=0;i<sentences.length;i++){const key=normalize(sentences[i]);if(seen.has(key))continue;seen.add(key);units.push({text:sentences[i],index:i,terms:new Set(words(sentences[i]))});}
 const n=units.length,ratio=length==="short"?.22:length==="long"?.65:.4;
 const requested=typeof length==="object"&&length!==null?Number(length.sentences):NaN;
 const target=Math.max(1,Math.min(n,30,Number.isFinite(requested)?Math.floor(requested):Math.ceil(n*ratio)));
 const df=new Map();
 for(const u of units)for(const w of u.terms)df.set(w,(df.get(w)||0)+1);
 for(const u of units){
  let score=0;for(const word of u.terms)score+=Math.log1p(df.get(word));
  u.score=score/Math.sqrt(Math.max(1,u.terms.size))+(u.index<2?.10:0);
  if(u.terms.size<3)u.score*=.45;
 }
 const chosen=[],unused=[...units];
 while(chosen.length<target&&unused.length){
  let best=-Infinity,pick=0;
  for(let i=0;i<unused.length;i++){
   const u=unused[i];let duplicate=0;
   for(const prev of chosen)duplicate=Math.max(duplicate,overlap(u.terms,prev.terms));
   const score=u.score*(1-.72*duplicate);
   if(score>best){best=score;pick=i;}
  }
  chosen.push(unused.splice(pick,1)[0]);
 }
 const selected=chosen.sort((a,b)=>a.index-b.index),summary=selected.map(s=>s.text).join("\n\n");
 const count=s=>(s.match(/\S+/g)||[]).length;
 return {summary,selected:selected.length,total:sentences.length,originalWords:count(text),summaryWords:count(summary)};
}
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const button=(label,fn,primary=false)=>{const b=el("button",primary?"creative-primary":"creative-button",label);b.type="button";b.onclick=fn;return b;};
function field(label,node){const labelEl=el("label","creative-field");labelEl.append(el("span","creative-label",label),node);return labelEl;}
function select(options,initial){const s=el("select","creative-input");for(const [value,label] of options){const o=el("option","",label);o.value=value;s.append(o);}s.value=initial;return s;}
function inputText(value,max=200){const i=el("input","creative-input");i.type="text";i.maxLength=max;i.value=value;return i;}
function section(title,desc){const c=el("section","creative-tool");c.append(el("h3","creative-heading",title),el("p","creative-muted",desc));return c;}
function actions(...buttons){const a=el("div","creative-actions");a.append(...buttons);return a;}
function download(blob,name){const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
export function createSummary({initial="",initialText=initial,onUse,onCanvas}={}){
 const body=section("Resume un texto","Herramienta extractiva: selecciona las frases más relevantes del original. No modifica los hechos ni usa servicios externos.");
 const area=el("textarea","creative-input creative-text");area.value=String(initialText).slice(0,SUMMARY_MAX);area.maxLength=SUMMARY_MAX;area.placeholder="Pega aquí el texto que quieres resumir…";area.rows=9;area.setAttribute("aria-label","Texto original");
 const size=select([["short","Breve"],["medium","Equilibrado"],["long","Detallado"]],"medium");
 const file=el("input","");file.type="file";file.accept=".txt,.md,.csv,.json,text/plain,text/markdown,text/csv,application/json";file.hidden=true;
 const status=el("p","creative-status");status.setAttribute("role","status");
 const output=el("div","creative-result");output.hidden=true;const result=el("pre","creative-extract");const metrics=el("p","creative-muted");let last="";
 const resetOutput=()=>{output.hidden=true;last="";status.textContent="";};
 area.addEventListener("input",resetOutput);size.addEventListener("change",resetOutput);
 file.onchange=async()=>{const f=file.files?.[0];file.value="";if(!f)return;if(f.size>800000||!/\.(txt|md|csv|json)$/i.test(f.name)){status.textContent="Elige un archivo .txt, .md, .csv o .json de hasta 800 KB.";return;}
 try{const value=await f.text();if(value.length>SUMMARY_MAX)throw Error("El archivo supera los 200.000 caracteres.");if(!body.isConnected)return;area.value=value;resetOutput();status.textContent="Archivo leído en este dispositivo: "+f.name;}catch(e){status.textContent=e.message||"No se pudo leer el archivo."; }};
 const summarize=button("Crear resumen",()=>{try{const data=summarizeText(area.value,size.value);if(!data.summary){status.textContent="Escribe o adjunta un texto primero.";return;}last=data.summary;result.textContent=last;metrics.textContent=data.summaryWords+" de "+data.originalWords+" palabras · "+data.selected+" de "+data.total+" frases";output.hidden=false;status.textContent="Resumen preparado.";}catch(e){status.textContent=e.message;}},true);
 const copy=button("Copiar",async()=>{try{await navigator.clipboard.writeText(last);status.textContent="Resumen copiado.";}catch{status.textContent="Selecciona el resumen para copiarlo."; }});
 const save=button("Descargar TXT",()=>download(new Blob([last],{type:"text/plain;charset=utf-8"}),"Nexus-resumen.txt"));
 const opts=actions(copy,save);if(typeof onUse==="function")opts.append(button("Usar en el chat",()=>onUse(last)));if(typeof onCanvas==="function")opts.append(button("Abrir en Canvas",()=>onCanvas(last)));
 output.append(el("h4","creative-subheading","Resumen"),metrics,result,opts);
 body.append(field("Texto original",area),file,actions(button("Adjuntar archivo",()=>file.click())),field("Extensión",size),summarize,output,status);return body;
}

const FORMATS={square:[1080,1080],portrait:[1080,1350],landscape:[1440,810],story:[720,1280]};
const PALETTES={
 navy:["#08162c","#123d83","#53c2ec","#fff8ec"],
 dusk:["#1d1025","#7e3156","#f1a36a","#fff4e8"],
 forest:["#092321","#126052","#d2e7ac","#f4f6df"],
 monochrome:["#101010","#414141","#aaa9aa","#fff"],
 ember:["#28110f","#a32921","#ffb45e","#fff5e7"],
};
const seedRand=seed=>{let x=(Number(seed)||1)>>>0;return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};};
const wrap=(ctx,text,width)=>{let line="",out=[];for(const word of String(text).split(/\s+/)){if(!word)continue;const candidate=line?line+" "+word:word;if(line&&ctx.measureText(candidate).width>width){out.push(line);line="";}if(ctx.measureText(word).width<=width){line=line?line+" "+word:word;}else{for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){out.push(line);line="";}line+=ch;}}}if(line)out.push(line);return out;};
function drawLines(ctx,text,x,y,width,font,maxLines,spacing,color){if(!String(text).trim())return 0;ctx.font=font;ctx.fillStyle=color;ctx.textBaseline="top";const lines=wrap(ctx,text,width),tail=lines.length>maxLines;for(let i=0;i<Math.min(maxLines,lines.length);i++){let line=lines[i];if(tail&&i===maxLines-1){while(line.length&&ctx.measureText(line+"…").width>width)line=line.slice(0,-1);line+="…";}ctx.fillText(line,x,y+i*spacing);}return Math.min(maxLines,lines.length)*spacing;}
function circle(ctx,x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
export function drawGraphic(canvas,options={}){
 const {format="square",palette="navy",template="orbit",title="",subtitle="",seed=1}=options;
 const [w,h]=FORMATS[format]||FORMATS.square,[dark,mid,accent,ink]=PALETTES[palette]||PALETTES.navy,rand=seedRand(seed);
 canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d");if(!ctx)throw Error("El dispositivo no ofrece un lienzo 2D.");
 const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,dark);g.addColorStop(1,mid);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const unit=Math.min(w,h),cx=w*.72,cy=h*.35;
 if(template==="landscape"){
  circle(ctx,w*.76,h*.30,unit*.15,accent);for(let ridge=0;ridge<4;ridge++){ctx.fillStyle=ridge%2?dark:mid;ctx.globalAlpha=.45+ridge*.16;ctx.beginPath();ctx.moveTo(0,h);for(let i=0;i<=14;i++){ctx.lineTo(i*w/14,h*(.48+ridge*.12)+(rand()-.5)*unit*.16);}ctx.lineTo(w,h);ctx.fill();}ctx.globalAlpha=1;
 }else if(template==="geometry"){
  for(let i=0;i<22;i++){const x=rand()*w,y=rand()*h*.75,s=unit*(.06+rand()*.22);ctx.save();ctx.translate(x,y);ctx.rotate(rand()*Math.PI);ctx.globalAlpha=.15+rand()*.5;ctx.fillStyle=i%3?accent:ink;if(i%2===0){ctx.fillRect(-s/2,-s/2,s,s);}else{circle(ctx,0,0,s/2,i%3?accent:ink);}ctx.restore();}
 }else if(template==="editorial"){
  const margin=unit*.08;ctx.strokeStyle=accent;ctx.lineWidth=unit*.004;ctx.strokeRect(margin,margin,w-margin*2,h-margin*2);ctx.save();ctx.translate(cx,cy);ctx.rotate(-.5);for(let n=0;n<11;n++){ctx.globalAlpha=.25+n*.055;ctx.fillStyle=n%2?accent:ink;ctx.fillRect(-unit*.23,n*unit*.035-unit*.23,unit*.46,unit*.018);}ctx.restore();ctx.globalAlpha=1;
 }else{
  const halo=ctx.createRadialGradient(cx,cy,0,cx,cy,unit*.44);halo.addColorStop(0,accent+"8c");halo.addColorStop(1,accent+"00");ctx.fillStyle=halo;ctx.fillRect(0,0,w,h);
  for(let n=0;n<10;n++){ctx.save();ctx.translate(cx,cy);ctx.rotate(n*.22+rand()*.1);ctx.strokeStyle=n%2?accent:ink;ctx.globalAlpha=.25;ctx.lineWidth=unit*.0025;ctx.beginPath();ctx.ellipse(0,0,unit*(.17+n*.017),unit*(.09+n*.008),0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  circle(ctx,cx,cy,unit*.065,accent);
  for(let n=0;n<95;n++){const x=rand()*w,y=rand()*h*.71,r=.8+rand()*unit*.0018;ctx.globalAlpha=.18+rand()*.45;circle(ctx,x,y,r,ink);}ctx.globalAlpha=1;
 }
 if(String(title).trim()||String(subtitle).trim()){
  const overlay=ctx.createLinearGradient(0,h*.40,0,h);overlay.addColorStop(0,dark+"00");overlay.addColorStop(1,dark);ctx.fillStyle=overlay;ctx.fillRect(0,h*.40,w,h*.60);
  const pad=unit*.08, titlePx=Math.round(unit*.075),subPx=Math.round(unit*.031),start=h*.58;
  const used=drawLines(ctx,title,pad,start,w-pad*2,"bold "+titlePx+"px system-ui, sans-serif",3,titlePx*1.1,ink);
  drawLines(ctx,subtitle,pad,start+used+unit*.025,w-pad*2,subPx+"px system-ui, sans-serif",3,subPx*1.35,ink);
 }
 return canvas;
}
export function createImageStudio({initial={}}={}){
 const body=section("Estudio de imágenes","Diseña gráficos originales con un editor local de plantillas. No es un generador de imágenes con IA.");
 const config={template:"orbit",palette:"navy",format:"square",title:"",subtitle:"",seed:Math.floor(Date.now()%4294967295),...initial};
 const controls=el("div","creative-controls");
 const canvas=el("canvas","creative-canvas");canvas.setAttribute("aria-label","Vista previa de tu gráfico");canvas.setAttribute("role","img");
 const settings=[
  ["Plantilla","template",select([["orbit","Órbitas"],["geometry","Geometría"],["editorial","Editorial"],["landscape","Paisaje abstracto"]],config.template)],
  ["Paleta","palette",select([["navy","Azul profundo"],["dusk","Atardecer"],["forest","Verde bosque"],["monochrome","Monocromo"],["ember","Rojo cálido"]],config.palette)],
  ["Tamaño","format",select([["square","Cuadrado · 1080 × 1080"],["portrait","Retrato · 1080 × 1350"],["landscape","Panorámico · 1440 × 810"],["story","Historia · 720 × 1280"]],config.format)],
  ["Título opcional","title",inputText(config.title,100)],["Texto secundario","subtitle",inputText(config.subtitle,180)]
 ];
 settings[3][2].placeholder="Tu título";settings[4][2].placeholder="Una línea descriptiva";
 const status=el("p","creative-status");status.setAttribute("role","status");
 const render=()=>{try{drawGraphic(canvas,config);status.textContent=canvas.width+" × "+canvas.height+" px";}catch(e){status.textContent=e.message;}};
 for(const [label,key,node] of settings){controls.append(field(label,node));node.addEventListener("input",()=>{config[key]=node.value;render();});}
 const preview=el("div","creative-preview");preview.append(canvas);
 const variation=button("Nueva variación",()=>{config.seed=(config.seed+1)>>>0;render();});
 const downloadPNG=button("Descargar PNG",()=>{try{canvas.toBlob(blob=>{if(!blob){status.textContent="No se pudo crear el archivo.";return;}download(blob,"Nexus-imagen.png");status.textContent="Imagen lista para descargar."; },"image/png");}catch{status.textContent="No se pudo exportar el gráfico."; }},true);
 body.append(preview,controls,actions(variation,downloadPNG),status);render();return body;
}
