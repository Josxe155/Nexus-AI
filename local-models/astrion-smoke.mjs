// Real, opt-in CPU smoke with the pinned Astrion weights and optional projector.
// Test image is a generated red disk on white, not a private/third-party photo.
import assert from "node:assert/strict";
import {deflateSync} from "node:zlib";
import {performance} from "node:perf_hooks";
import {runLLM,modelStatus,visionStatus} from "./llm.mjs";
const mode=process.argv[2]||"text";
const modelId="nexus-astrion";
function u32(x){const b=Buffer.alloc(4);b.writeUInt32BE(x>>>0);return b;}
function crc(b){let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(tag,data){const p=Buffer.concat([Buffer.from(tag),data]);return Buffer.concat([u32(data.length),p,u32(crc(p))]);}
function image(){
 const w=256,h=256,raw=Buffer.alloc((w*3+1)*h,255);
 for(let y=0;y<h;y++){const row=y*(w*3+1);raw[row]=0;for(let x=0;x<w;x++)if((x-128)**2+(y-128)**2<86**2){const at=row+1+x*3;raw[at]=225;raw[at+1]=20;raw[at+2]=35;}}
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",Buffer.concat([u32(w),u32(h),Buffer.from([8,2,0,0,0])])),chunk("IDAT",deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]);
}
if(!["text","vision"].includes(mode))throw Error("Uso: node local-models/astrion-smoke.mjs text|vision");
const status=mode==="vision"?visionStatus():modelStatus(modelId);if(!status.available)throw Error(status.reason);
const prompt=mode==="vision"?"Describe únicamente la figura central y su color, en español."
 :"Responde en tres líneas: capital de Ecuador, resultado numérico de 19 por 7, y código de una función Python llamada doble(x) que devuelve x por 2.";
let updates=0,prior="";
const start=performance.now();
const result=await runLLM({modelId,messages:[{role:"user",content:prompt}],...(mode==="vision"?{imageBytes:image()}:{}),contextSize:1024,maxTokens:mode==="vision"?48:128,threads:2,onToken(text){assert(text.startsWith(prior));prior=text;updates++;}});
const passed=mode==="vision"?/c[ií]rculo|disco|redond/i.test(result)&&/roj[oa]|red/i.test(result):/quito/i.test(result)&&/133/.test(result)&&/def\s+doble\s*\(/i.test(result)&&/x\s*\*\s*2|2\s*\*\s*x/i.test(result);
console.log(JSON.stringify({mode,result,updates,seconds:Math.round((performance.now()-start)/100)/10,passed},null,2));assert(updates>0);assert(passed,"La prueba real no produjo el resultado esperado.");
