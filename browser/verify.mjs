import fs from "node:fs";
import {NexusCPU,parseSafeTensors} from "./engine.mjs";
const dir="models/nexus-mini", read=p=>JSON.parse(fs.readFileSync(dir+"/"+p,"utf8"));
const b=fs.readFileSync(dir+"/model.safetensors");
const model=new NexusCPU(read("config.json"),read("tokenizer.json"),parseSafeTensors(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));

const rows=[...read("seen-evaluation.json"),...read("heldout-evaluation.json")];let match=0;
for(const row of rows){let output=await model.generate(row.prompt);if(output===row.response)match++;else console.log("DIFF",row.prompt,JSON.stringify(row.response),JSON.stringify(output));}
console.log("Coincidencia CPU JS / PyTorch:",match+"/"+rows.length);
if(match!==rows.length)throw Error("Diferencias detectadas");

if(fs.existsSync("models/nexus-mobile-plus/evaluation.json")){
 const d="models/nexus-mobile-plus",r=p=>JSON.parse(fs.readFileSync(d+"/"+p,"utf8")),b=fs.readFileSync(d+"/model.safetensors");
 const candidate=new NexusCPU(r("config.json"),r("tokenizer.json"),parseSafeTensors(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
 const report=r("evaluation.json"),cases=[...report.anchors.results,...report.previous_heldout.results,...report.new_heldout.results,...report.factual_screen.results];let count=0;
 for(const row of cases){if(await candidate.generate(row.prompt)===row.response)count++;else console.log("DIFF candidate",row.prompt);}
 console.log("Paridad mobile-plus:",count+"/"+cases.length);if(count!==cases.length)throw Error("Diferencias de inferencia");
}
