import fs from "node:fs";
import {NexusCPU,parseSafeTensors} from "./engine.mjs";
const dir="models/nexus-mini", read=p=>JSON.parse(fs.readFileSync(dir+"/"+p,"utf8"));
const b=fs.readFileSync(dir+"/model.safetensors");
const model=new NexusCPU(read("config.json"),read("tokenizer.json"),parseSafeTensors(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));

const rows=[...read("seen-evaluation.json"),...read("heldout-evaluation.json")];let match=0;
for(const row of rows){let output=await model.generate(row.prompt);if(output===row.response)match++;else console.log("DIFF",row.prompt,JSON.stringify(row.response),JSON.stringify(output));}
console.log("Coincidencia CPU JS / PyTorch:",match+"/"+rows.length);
if(match!==rows.length)throw Error("Diferencias detectadas");
