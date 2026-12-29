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
 violet:["#17122f","#5545a5","#e29aff","#fff3fb"],
 ocean:["#061b2c","#087f9c","#a0f9f4","#f1ffff"],
 sunrise:["#2f1627","#ba593c","#ffcf79","#fff8e4"],
};
const seedRand=seed=>{let x=(Number(seed)||1)>>>0;return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};};
const wrap=(ctx,text,width)=>{let line="",out=[];for(const word of String(text).split(/\s+/)){if(!word)continue;const candidate=line?line+" "+word:word;if(line&&ctx.measureText(candidate).width>width){out.push(line);line="";}if(ctx.measureText(word).width<=width){line=line?line+" "+word:word;}else{for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){out.push(line);line="";}line+=ch;}}}if(line)out.push(line);return out;};
function drawLines(ctx,text,x,y,width,font,maxLines,spacing,color){if(!String(text).trim())return 0;ctx.font=font;ctx.fillStyle=color;ctx.textBaseline="top";const lines=wrap(ctx,text,width),tail=lines.length>maxLines;for(let i=0;i<Math.min(maxLines,lines.length);i++){let line=lines[i];if(tail&&i===maxLines-1){while(line.length&&ctx.measureText(line+"…").width>width)line=line.slice(0,-1);line+="…";}ctx.fillText(line,x,y+i*spacing);}return Math.min(maxLines,lines.length)*spacing;}
function circle(ctx,x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
const TEMPLATES=[
 ["orbit","Órbitas"],["cosmos","Universo y planetas"],["landscape","Montañas y naturaleza"],["ocean","Mar y costa"],
 ["city","Ciudad ilustrada"],["fireball","Energía y fuego"],["geometry","Geometría"],["editorial","Editorial"]
];
const STYLES=[["illustration","Ilustración"],["cinematic","Cinematográfico"],["minimal","Minimalista"]];
const has=(text,pattern)=>pattern.test(text);
function hashText(s){let h=2166136261;for(const ch of s){h^=ch.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
/**
 * Recognizes only known local motifs. It never fabricates support for arbitrary
 * prompt content; callers can surface the detected class or choose it manually.
 */
export function interpretImagePrompt(input,base={}){
 const source=String(input||"").trim().slice(0,500),text=normalize(source);
 if(!source)return {...base,recognized:false};
 const match=[
 ["fireball",/\b(?:fuego|llama[s]?|fireball|fire|jutsu|volcan|ember|bola de energia)\b/],
 ["city",/\b(?:ciudad|rascacielos|edificio[s]?|city|skyline|metropolis|urbano)\b/],
 ["ocean",/\b(?:mar|oceano|playa|costa|ola[s]?|sea|ocean|beach)\b/],
 ["cosmos",/\b(?:espacio|galaxia|planeta[s]?|universo|cosmos|astral|planet|space|nebula|saturno)\b/],
 ["landscape",/\b(?:montana[s]?|montes|paisaje|bosque|naturaleza|lago|rio|mountain|forest)\b/],
 ["editorial",/\b(?:cartel|poster|portada|editorial|afiche)\b/],
 ["geometry",/\b(?:abstracto|abstracta|geometria|formas|abstract|geometric)\b/],
 ["orbit",/\b(?:orbita[s]?|atomos?|orbit)\b/]
 ].find(([,re])=>has(text,re));
 const chapter=match?.[0]||base.template||"orbit";
 let palette=({cosmos:"violet",landscape:"forest",ocean:"ocean",city:"navy",fireball:"ember"})[chapter]||base.palette||"navy";
 const colors=[["monochrome",/\b(?:blanco y negro|monocrom[oa]|gris|escala de grises)\b/],["ember",/\b(?:rojo[s]?|naranja[s]?|red|orange)\b/],["sunrise",/\b(?:amanecer|atardecer|puesta de sol|sunset|sunrise|dorado)\b/],["forest",/\b(?:verde[s]?|green)\b/],["navy",/\b(?:azul(?:es)?|blue)\b/],["violet",/\b(?:morado[s]?|violeta[s]?|purpura|lila|purple)\b/],["ocean",/\b(?:turquesa|cian|cyan)\b/]];
 palette=colors.find(([,re])=>has(text,re))?.[0]||palette;
 const style=has(text,/\b(?:minimalista|minimal|simple)\b/)?"minimal":has(text,/\b(?:cinematico|cinematografico|realista|realistic|cinematic)\b/)?"cinematic":has(text,/\b(?:ilustracion|dibujo|anime|manga|ilustrado)\b/)?"illustration":base.style||"illustration";
 const format=has(text,/\b(?:vertical|historia|story|9:16)\b/)?"story":has(text,/\b(?:retrato|4:5)\b/)?"portrait":has(text,/\b(?:panoramico|horizontal|16:9)\b/)?"landscape":has(text,/\b(?:cuadrado|1:1)\b/)?"square":base.format||"square";
 return {...base,template:chapter,palette,style,format,recognized:!!match,seed:hashText(source),prompt:source,details:{
  night:has(text,/\b(?:noche|nocturn[oa]s?|night|oscur[oa]s?)\b/),moon:has(text,/\b(?:luna|moon)\b/),sun:has(text,/\b(?:sol|sun|amanecer|atardecer)\b/),
  water:has(text,/\b(?:rio|lago|agua|water|river|lake|reflejo[s]?)\b/),birds:has(text,/\b(?:ave[s]?|pajaro[s]?|bird[s]?)\b/),trees:has(text,/\b(?:arbol(?:es)?|bosque|tree[s]?|forest)\b/),
  stars:has(text,/\b(?:estrella[s]?|star[s]?|constelacion)\b/),rings:has(text,/\b(?:anillo[s]?|saturno|ring[s]?)\b/)
 }};
}
function polygon(ctx,points,color){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.closePath();ctx.fill();}
function alpha(ctx,value,fn){ctx.save();ctx.globalAlpha=value;fn();ctx.restore();}
const mix=(a,b,t)=>{const expand=s=>s.length===4?"#"+s.slice(1).split("").map(c=>c+c).join(""):s;const x=expand(a),y=expand(b);return "#"+[1,3,5].map(n=>Math.round(parseInt(x.slice(n,n+2),16)*(1-t)+parseInt(y.slice(n,n+2),16)*t).toString(16).padStart(2,"0")).join("");};
function glow(ctx,x,y,r,color,a=.7){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,mix(color,"#000000",0)+"00");alpha(ctx,a,()=>{ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);});}
function sky(ctx,w,h,p,rand,detail,count=95){const [dark,mid,accent,ink]=p,r=Math.min(w,h);for(let i=0;i<count;i++){const x=rand()*w,y=rand()*h*.66;alpha(ctx,.16+rand()*.65,()=>circle(ctx,x,y,(.6+rand()*1.9)*r/900,ink));}
 for(let i=0;i<5;i++){const x=rand()*w,y=rand()*h*.48;alpha(ctx,.4,()=>{ctx.strokeStyle=ink;ctx.lineWidth=r*.001;ctx.beginPath();ctx.moveTo(x-r*.008,y);ctx.lineTo(x+r*.008,y);ctx.moveTo(x,y-r*.008);ctx.lineTo(x,y+r*.008);ctx.stroke();});}}
function drawMountains(ctx,w,h,p,rand,detail,style){
 const [dark,mid,accent,ink]=p,u=Math.min(w,h),minimal=style==="minimal";
 const night=detail.night||detail.moon,water=detail.water,lightX=w*.67,lightY=h*.24;
 if(night||detail.stars)sky(ctx,w,h,p,rand,detail,minimal?30:110);
 glow(ctx,lightX,lightY,u*.28,accent,night?.3:.5);circle(ctx,lightX,lightY,u*.113,night?ink:accent);
 if(detail.moon){circle(ctx,lightX+u*.036,lightY-u*.032,u*.1,mix(dark,mid,.3));}
 const max=water?h*.64:h*.94;
 for(let layer=0;layer<(minimal?3:5);layer++){
  const n=11,base=h*(.46+layer*.10),amp=u*(.075+layer*.008),pts=[[0,max]];
  for(let i=0;i<=n;i++){const y=Math.min(max,base+amp*(Math.sin(i*.9+layer*2)*(0.5+rand()*.6)+rand()*.8));pts.push([i*w/n,y]);}
  pts.push([w,max]);polygon(ctx,pts,mix(mix(mid,accent,.18),dark,layer*.20));
  if(!minimal&&layer<3){alpha(ctx,.14,()=>{ctx.strokeStyle=ink;ctx.lineWidth=u*.0014;ctx.beginPath();ctx.moveTo(...pts[1]);for(const pt of pts.slice(2,-1))ctx.lineTo(...pt);ctx.stroke();});}
 }
 if(water){
  const g=ctx.createLinearGradient(0,h*.63,0,h);g.addColorStop(0,mid);g.addColorStop(1,dark);ctx.fillStyle=g;ctx.fillRect(0,h*.64,w,h*.36);
  for(let i=0;i<50;i++){const y=h*(.65+rand()*.34),spread=u*(.04+rand()*.1)*(1+(y-h*.65)/h*4),x=lightX+(rand()-.5)*spread*3;alpha(ctx,.08+rand()*.25,()=>{ctx.strokeStyle=accent;ctx.lineWidth=u*.002;ctx.beginPath();ctx.moveTo(x-spread/2,y);ctx.lineTo(x+spread/2,y);ctx.stroke();});}
 }
 if(detail.trees||!water&&!minimal){
  for(let i=0;i<(minimal?9:26);i++){const x=rand()*w,y=h*(water?.66:.85)+rand()*h*(water?.04:.16),height=u*(.045+rand()*.17);if(water&&x>w*.2&&x<w*.8)continue;const width=height*.30;ctx.fillStyle=dark;ctx.fillRect(x-width*.075,y-height/2,width*.15,height/2);for(let j=0;j<3;j++)polygon(ctx,[[x,y-height+j*height*.18],[x-width*(.6+j*.22),y-height+j*height*.18+height*.48],[x+width*(.6+j*.22),y-height+j*height*.18+height*.48]],dark);}
 }
 if(detail.birds){for(let i=0;i<7;i++){const x=w*(.20+rand()*.48),y=h*(.19+rand()*.18),r=u*(.006+rand()*.009);ctx.strokeStyle=dark;ctx.lineWidth=u*.002;ctx.beginPath();ctx.moveTo(x-r,y-r/2);ctx.quadraticCurveTo(x-r/3,y-r,x,y);ctx.quadraticCurveTo(x+r/2,y-r,x+r,y-r/2);ctx.stroke();}}
}
function drawCosmos(ctx,w,h,p,rand,detail,style){
 const [dark,mid,accent,ink]=p,u=Math.min(w,h),minimal=style==="minimal",cx=w*.60,cy=h*.43,r=u*.28;
 for(let i=0;i<(minimal?3:10);i++)glow(ctx,w*(.2+rand()*.7),h*(.15+rand()*.6),u*(.12+rand()*.28),i%2?accent:mid,.06+rand()*.16);
 sky(ctx,w,h,p,rand,detail,minimal?50:240);
 const ring=detail.rings||!minimal,rot=-.22;
 if(ring){ctx.save();ctx.translate(cx,cy);ctx.rotate(rot);for(let i=0;i<8;i++){ctx.beginPath();ctx.strokeStyle=mix(accent,ink,i/12);ctx.globalAlpha=.14+i*.025;ctx.lineWidth=u*(.008+i*.001);ctx.ellipse(0,0,r*(1.37+i*.06),r*.32*(1+i*.07),0,Math.PI,Math.PI*2);ctx.stroke();}ctx.restore();}
 glow(ctx,cx,cy,r*1.45,accent,.34);
 const g=ctx.createRadialGradient(cx-r*.42,cy-r*.45,r*.04,cx,cy,r*1.12);g.addColorStop(0,mix(accent,ink,.48));g.addColorStop(.53,mid);g.addColorStop(1,dark);ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.clip();ctx.fillStyle=g;ctx.fillRect(cx-r,cy-r,r*2,r*2);
 if(!minimal){for(let i=0;i<32;i++){const y=cy-r+rand()*r*2;alpha(ctx,.10+rand()*.13,()=>{ctx.strokeStyle=i%2?ink:accent;ctx.lineWidth=r*(.01+rand()*.07);ctx.beginPath();ctx.moveTo(cx-r,y);ctx.bezierCurveTo(cx-r*.4,y-r*.12,cx+r*.5,y+r*.15,cx+r,y-r*.04);ctx.stroke();});}}
 ctx.restore();
 if(ring){ctx.save();ctx.translate(cx,cy);ctx.rotate(rot);for(let i=0;i<8;i++){ctx.beginPath();ctx.strokeStyle=mix(accent,ink,i/12);ctx.globalAlpha=.20+i*.04;ctx.lineWidth=u*(.008+i*.001);ctx.ellipse(0,0,r*(1.37+i*.06),r*.32*(1+i*.07),0,0,Math.PI);ctx.stroke();}ctx.restore();}
 if(detail.moon||!minimal){const x=w*.22,y=h*.24,small=u*.066;glow(ctx,x,y,small*1.6,accent,.22);const m=ctx.createLinearGradient(x-small,y-small,x+small,y+small);m.addColorStop(0,ink);m.addColorStop(1,dark);circle(ctx,x,y,small,m);}
}
function drawOcean(ctx,w,h,p,rand,detail,style){
 const [dark,mid,accent,ink]=p,u=Math.min(w,h),minimal=style==="minimal",cx=w*.70,cy=h*.32,horizon=h*.52;
 if(detail.night||detail.stars)sky(ctx,w,h,p,rand,detail,80);
 glow(ctx,cx,cy,u*.30,accent,.5);circle(ctx,cx,cy,u*.12,detail.moon?ink:accent);
 const g=ctx.createLinearGradient(0,horizon,0,h);g.addColorStop(0,mix(mid,accent,.13));g.addColorStop(1,dark);ctx.fillStyle=g;ctx.fillRect(0,horizon,w,h-horizon);
 // Layered perspective waves and reflected light.
 for(let j=0;j<(minimal?8:28);j++){const t=j/(minimal?8:28),y=horizon+(h-horizon)*t*t,amp=u*(.004+.025*t);ctx.strokeStyle=mix(accent,dark,t*.25);ctx.globalAlpha=.15+.23*t;ctx.lineWidth=u*(.001+.003*t);ctx.beginPath();for(let i=0;i<=22;i++){const x=w*i/22,yy=y+Math.sin(i*1.05+j*.7)*amp+rand()*amp*.32;if(i===0)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);}ctx.stroke();}ctx.globalAlpha=1;
 for(let i=0;i<(minimal?20:100);i++){const t=rand(),y=horizon+(h-horizon)*t,x=cx+(rand()-.5)*u*(.12+.5*t),len=u*(.013+rand()*.05)*(.4+t);alpha(ctx,.12+rand()*.33,()=>{ctx.strokeStyle=ink;ctx.lineWidth=u*.002;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len,y);ctx.stroke();});}
 if(!minimal){const pts=[[0,h],[w,h]];for(let i=0;i<=20;i++){const x=w-i*w/20;pts.push([x,h*.9+Math.sin(i*.17)*u*.045]);}polygon(ctx,pts,mix(dark,mid,.25));}
}
function drawCity(ctx,w,h,p,rand,detail,style){
 const [dark,mid,accent,ink]=p,u=Math.min(w,h),minimal=style==="minimal";
 if(detail.night||detail.moon||detail.stars)sky(ctx,w,h,p,rand,detail,minimal?40:120);
 glow(ctx,w*.71,h*.22,u*.34,accent,.35);circle(ctx,w*.71,h*.22,u*.10,detail.moon?ink:accent);
 const ground=h*(detail.water?.77:.88);
 for(let layer=0;layer<(minimal?2:3);layer++){
  let x=-u*.03;const shade=mix(mid,dark,.33+layer*.27),base=ground+layer*u*.018;
  while(x<w){const bw=u*(.055+rand()*.095),bh=u*(.13+rand()*.36)*(1+layer*.13),y=base-bh;
   ctx.fillStyle=shade;ctx.fillRect(x,y,bw,base-y);
   if(rand()>.55)ctx.fillRect(x+bw*.43,y-u*.025,bw*.10,u*.025);
   if(!minimal||layer===1){const gap=u*(.017+layer*.003),sz=gap*.46;for(let yy=y+gap;yy<base-gap;yy+=gap)for(let xx=x+gap*.55;xx<x+bw-gap*.35;xx+=gap){if(rand()>.54)alpha(ctx,.18+rand()*.52,()=>{ctx.fillStyle=accent;ctx.fillRect(xx,yy,sz,sz*1.16);});}}
   x+=bw+u*.007;
  }
 }
 ctx.fillStyle=dark;ctx.fillRect(0,ground+u*.045,w,h-(ground+u*.045));
 if(detail.water){for(let i=0;i<120;i++)alpha(ctx,.06+rand()*.24,()=>{ctx.fillStyle=accent;ctx.fillRect(rand()*w,ground+u*.045+rand()*h*.18,u*(.007+rand()*.035),u*.002);});}
 else alpha(ctx,.4,()=>{ctx.strokeStyle=accent;ctx.lineWidth=u*.002;ctx.beginPath();ctx.moveTo(0,ground+u*.065);ctx.lineTo(w,ground+u*.065);ctx.stroke();});
}
function drawFireball(ctx,w,h,p,rand,detail,style){
 const [dark,mid,accent,ink]=p,u=Math.min(w,h),minimal=style==="minimal",cx=w*.55,cy=h*.42,r=u*.19;
 glow(ctx,cx,cy,u*.55,mid,.74);glow(ctx,cx,cy,u*.44,accent,.42);
 // Ribbon-like flames follow seeded curved paths around an energetic core.
 for(let i=0;i<(minimal?13:38);i++){
  const a=i*.52+rand()*.33,reach=r*(1.5+rand()*.87),swirl=.48+rand()*.6;
  const pp=(rad,angle)=>[cx+rad*Math.cos(angle),cy+rad*Math.sin(angle)];
  const start=pp(r*.70,a),tip=pp(reach,a+swirl),edge=pp(r*.90,a+.32);
  const g=ctx.createLinearGradient(...start,...tip);g.addColorStop(0,mix(ink,accent,.25));g.addColorStop(.36,accent);g.addColorStop(.76,mid);g.addColorStop(1,mid+"00");
  alpha(ctx,.58+rand()*.4,()=>{ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(...start);ctx.bezierCurveTo(...pp(r*1.65,a-.10),...pp(reach*.75,a+swirl*.7),...tip);ctx.bezierCurveTo(...pp(reach*.92,a+swirl+.25),...pp(r*1.46,a+.67),...edge);ctx.closePath();ctx.fill();});}
 glow(ctx,cx,cy,r*1.44,accent,.7);const core=ctx.createRadialGradient(cx-r*.15,cy-r*.15,0,cx,cy,r);core.addColorStop(0,ink);core.addColorStop(.45,mix(ink,accent,.28));core.addColorStop(.82,accent);core.addColorStop(1,mid);circle(ctx,cx,cy,r,core);
 for(let i=0;i<(minimal?18:100);i++){const a=rand()*Math.PI*2,d=r*(1.35+rand()*2.95),x=cx+d*Math.cos(a),y=cy+d*Math.sin(a),size=u*(.0015+rand()*.004);alpha(ctx,.22+rand()*.69,()=>{circle(ctx,x,y,size,i%3?accent:ink);});}
}
export function drawGraphic(canvas,options={}){
 const {format="square",palette="navy",template="orbit",title="",subtitle="",seed=1,style="illustration",details={}}=options;
 const [w,h]=FORMATS[format]||FORMATS.square,p=PALETTES[palette]||PALETTES.navy,[dark,mid,accent,ink]=p,rand=seedRand(seed);
 canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d");if(!ctx)throw Error("El dispositivo no ofrece un lienzo 2D.");
 const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,dark);g.addColorStop(.60,mid);g.addColorStop(1,mix(mid,dark,.6));ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const unit=Math.min(w,h),cx=w*.72,cy=h*.35;
 if(template==="landscape")drawMountains(ctx,w,h,p,rand,details,style);
 else if(template==="cosmos")drawCosmos(ctx,w,h,p,rand,details,style);
 else if(template==="ocean")drawOcean(ctx,w,h,p,rand,details,style);
 else if(template==="city")drawCity(ctx,w,h,p,rand,details,style);
 else if(template==="fireball")drawFireball(ctx,w,h,p,rand,details,style);
 else if(template==="geometry"){
  for(let i=0;i<(style==="minimal"?8:22);i++){const x=rand()*w,y=rand()*h*.75,s=unit*(.06+rand()*.22);ctx.save();ctx.translate(x,y);ctx.rotate(rand()*Math.PI);ctx.globalAlpha=.15+rand()*.5;ctx.fillStyle=i%3?accent:ink;if(i%2===0){ctx.fillRect(-s/2,-s/2,s,s);}else{circle(ctx,0,0,s/2,i%3?accent:ink);}ctx.restore();}
 }else if(template==="editorial"){
  const margin=unit*.08;ctx.strokeStyle=accent;ctx.lineWidth=unit*.004;ctx.strokeRect(margin,margin,w-margin*2,h-margin*2);ctx.save();ctx.translate(cx,cy);ctx.rotate(-.5);for(let n=0;n<11;n++){ctx.globalAlpha=.25+n*.055;ctx.fillStyle=n%2?accent:ink;ctx.fillRect(-unit*.23,n*unit*.035-unit*.23,unit*.46,unit*.018);}ctx.restore();ctx.globalAlpha=1;
 }else{
  const halo=ctx.createRadialGradient(cx,cy,0,cx,cy,unit*.44);halo.addColorStop(0,accent+"8c");halo.addColorStop(1,accent+"00");ctx.fillStyle=halo;ctx.fillRect(0,0,w,h);
  for(let n=0;n<(style==="minimal"?5:10);n++){ctx.save();ctx.translate(cx,cy);ctx.rotate(n*.22+rand()*.1);ctx.strokeStyle=n%2?accent:ink;ctx.globalAlpha=.25;ctx.lineWidth=unit*.0025;ctx.beginPath();ctx.ellipse(0,0,unit*(.17+n*.017),unit*(.09+n*.008),0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  circle(ctx,cx,cy,unit*.065,accent);
  for(let n=0;n<95;n++){const x=rand()*w,y=rand()*h*.71,r=.8+rand()*unit*.0018;ctx.globalAlpha=.18+rand()*.45;circle(ctx,x,y,r,ink);}ctx.globalAlpha=1;
 }
 if(style==="cinematic"){
  const vignette=ctx.createRadialGradient(w*.53,h*.43,unit*.12,w*.5,h*.42,Math.max(w,h)*.75);vignette.addColorStop(0,dark+"00");vignette.addColorStop(1,dark+"d9");ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
  alpha(ctx,.13,()=>{for(let i=0;i<1300;i++){ctx.fillStyle=i%2?ink:dark;ctx.fillRect(rand()*w,rand()*h,1+rand()*1.5,1+rand()*1.5);}});
 }
 if(String(title).trim()||String(subtitle).trim()){
  const overlay=ctx.createLinearGradient(0,h*.40,0,h);overlay.addColorStop(0,dark+"00");overlay.addColorStop(1,dark);ctx.fillStyle=overlay;ctx.fillRect(0,h*.40,w,h*.60);
  const pad=unit*.08,titlePx=Math.round(unit*.075),subPx=Math.round(unit*.031),start=h*.58;
  const used=drawLines(ctx,title,pad,start,w-pad*2,"bold "+titlePx+"px system-ui, sans-serif",3,titlePx*1.1,ink);
  drawLines(ctx,subtitle,pad,start+used+unit*.025,w-pad*2,subPx+"px system-ui, sans-serif",3,subPx*1.35,ink);
 }
 return canvas;
}
export function createImageStudio({initial={}}={}){
 const body=section("Estudio de imágenes","Crea ilustraciones procedurales con motivos locales, colores y estilos. Interpreta palabras clave para diseñar una escena; no es IA generativa de difusión.");
 body.classList.add("creative-image-studio");
 let config={template:"orbit",palette:"navy",format:"square",style:"illustration",title:"",subtitle:"",seed:Math.floor(Date.now()%4294967295),details:{},...initial};
 const controls=el("div","creative-controls");
 const canvas=el("canvas","creative-canvas");canvas.setAttribute("aria-label","Vista previa de tu gráfico");canvas.setAttribute("role","img");
 const prompt=el("textarea","creative-input creative-prompt");prompt.rows=3;prompt.maxLength=500;prompt.placeholder="Ej.: una galaxia violeta con un planeta de anillos y estrellas";prompt.value=config.prompt||"";
 const promptCard=el("div","creative-prompt-card");
 const guidance=el("p","creative-status creative-interpretation");guidance.setAttribute("role","status");
 const examples=el("div","creative-examples");
 const status=el("p","creative-status");status.setAttribute("role","status");
 const settings=[
  ["Plantilla","template",select(TEMPLATES,config.template)],
  ["Paleta","palette",select([["navy","Azul profundo"],["dusk","Atardecer"],["forest","Verde bosque"],["monochrome","Monocromo"],["ember","Rojo cálido"],["violet","Galaxia violeta"],["ocean","Turquesa"],["sunrise","Amanecer dorado"]],config.palette)],
  ["Estilo","style",select(STYLES,config.style)],
  ["Tamaño","format",select([["square","Cuadrado · 1080 × 1080"],["portrait","Retrato · 1080 × 1350"],["landscape","Panorámico · 1440 × 810"],["story","Historia · 720 × 1280"]],config.format)],
  ["Título opcional","title",inputText(config.title,100)],["Texto secundario","subtitle",inputText(config.subtitle,180)]
 ];
 settings[4][2].placeholder="Tu título";settings[5][2].placeholder="Una línea descriptiva";
 let pending=0;
 const render=()=>{try{drawGraphic(canvas,config);status.textContent=canvas.width+" × "+canvas.height+" px · PNG · Local";}catch(e){status.textContent=e.message;}};
 const drawSoon=()=>{if(pending)cancelAnimationFrame(pending);pending=requestAnimationFrame(()=>{pending=0;render();});};
 const applyPrompt=()=>{
  if(!prompt.value.trim()){guidance.textContent="Escribe una escena o elige uno de los ejemplos.";return;}
  config=interpretImagePrompt(prompt.value,config);
  for(const [,key,node] of settings)node.value=config[key];
  const name=TEMPLATES.find(([id])=>id===config.template)?.[1]||"Órbitas";
  guidance.textContent=config.recognized?"Motivo reconocido: "+name+". Puedes ajustar sus controles.":"No encontré un motivo compatible. Usaré "+name+"; prueba un paisaje, el océano, una ciudad, el cosmos, fuego o geometría.";
  if(pending){cancelAnimationFrame(pending);pending=0;}render();
 };
 for(const [label,value] of [["Fuego","Una bola de fuego roja, estilo anime, cuadrada"],["Universo","Un planeta violeta con anillos y estrellas, panorámico"],["Paisaje","Montañas con lago, árboles y luna al atardecer"],["Ciudad","Una ciudad nocturna de edificios azules con reflejos en el agua"],["Océano","Mar turquesa y sol al amanecer, panorámico"]]){const b=button(label,()=>{prompt.value=value;applyPrompt();});b.classList.add("creative-chip");examples.append(b);}
 const generate=button("Crear ilustración",applyPrompt,true);
 promptCard.append(field("Describe tu imagen",prompt),examples,actions(generate),guidance);
 for(const [label,key,node] of settings){controls.append(field(label,node));node.addEventListener("input",()=>{config[key]=node.value;drawSoon();});}
 const preview=el("div","creative-preview");preview.append(canvas);
 const variation=button("Nueva variación",()=>{config.seed=(config.seed+1)>>>0;render();});
 const downloadPNG=button("Descargar PNG",()=>{try{if(pending){cancelAnimationFrame(pending);pending=0;render();}canvas.toBlob(blob=>{if(!blob){status.textContent="No se pudo crear el archivo.";return;}download(blob,"Nexus-imagen.png");status.textContent="Imagen lista para descargar."; },"image/png");}catch{status.textContent="No se pudo exportar el gráfico."; }},true);
 const panel=el("div","creative-image-panel");panel.append(preview,controls);
 body.append(promptCard,panel,actions(variation,downloadPNG),status);render();return body;
}
