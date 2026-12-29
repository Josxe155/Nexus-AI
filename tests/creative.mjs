import assert from "node:assert/strict";
import {summarizeText,drawGraphic,SUMMARY_MAX} from "../browser/creative.mjs";
const text="El fenómeno de El Niño modifica las temperaturas del océano Pacífico. Las corrientes cálidas cambian los patrones de lluvia. El transporte urbano puede sufrir retrasos durante las inundaciones. La prevención requiere vigilar las alertas meteorológicas locales. En Ecuador, las zonas costeras pueden recibir precipitaciones intensas. Proteger viviendas y drenajes reduce el impacto de las inundaciones. Las escuelas también pueden preparar rutas de evacuación.";
const short=summarizeText(text,"short"),medium=summarizeText(text,"medium"),long=summarizeText(text,"long");
assert.equal(short.selected,2);assert.equal(medium.selected,3);assert.equal(long.selected,5);
assert(short.summaryWords<medium.summaryWords);assert(medium.summaryWords<long.summaryWords);
assert.equal(summarizeText(text,{sentences:1}).selected,1);
assert.equal(summarizeText(text,{sentences:999}).selected,7);
for(const x of [short,medium,long]){let index=-1;for(const s of x.summary.split("\n\n")){assert(text.includes(s));const i=text.indexOf(s);assert(i>index);index=i;}}
assert.equal(summarizeText("Una frase completa.").summary,"Una frase completa.");
assert.equal(summarizeText("").summary,"");
assert.equal(summarizeText("La misma frase. La misma frase.").summary,"La misma frase.");
assert.throws(()=>summarizeText("x".repeat(SUMMARY_MAX+1)),/200.000/);
assert.throws(()=>summarizeText("A.\n".repeat(6100)),/demasiadas/);
const grad={addColorStop(){}},ops=[];
const ctx=new Proxy({measureText:s=>({width:s.length*12}),createLinearGradient:()=>grad,createRadialGradient:()=>grad},{get(target,key){return target[key]??((...args)=>{ops.push([key,...args]);});},set(target,key,value){target[key]=value;return true;}});
const canvas={getContext:()=>ctx};
for(const [name,w,h] of [["square",1080,1080],["portrait",1080,1350],["landscape",1440,810],["story",720,1280]]){
 for(const template of ["orbit","geometry","editorial","landscape"]){
  ops.length=0;drawGraphic(canvas,{format:name,template,title:"Nexus",subtitle:"Prueba",seed:42});
  assert.equal(canvas.width,w);assert.equal(canvas.height,h);assert(ops.some(x=>x[0]==="fillRect"));
  assert(ops.some(x=>x[0]==="fillText"&&x[1]==="Nexus"));
 }
}
console.log("Summary and 16 image combinations passed.");
