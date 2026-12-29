import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {VISION_CATEGORIES,VISION_PALETTES,parseVisionMini,colorizeVision} from "../browser/vision-mini.mjs";
const root=new URL("../models/vision-mini/",import.meta.url);
const model=JSON.parse(readFileSync(new URL("model.json",root),"utf8"));
const fixture=JSON.parse(readFileSync(new URL("parity.json",root),"utf8"));
const evaluation=JSON.parse(readFileSync(new URL("evaluation.json",root),"utf8"));
const engine=parseVisionMini(model);
assert.equal(engine.parameters,evaluation.parameters);
for(let i=0;i<fixture.input.length;i++){
 const expected=fixture.output[i],actual=engine.predict(fixture.input[i]);
 assert.equal(actual.length,1024);
 assert(actual.every((v,j)=>Math.abs(v-expected[j])<.0001),"JS inference parity");
}
for(const {id} of VISION_CATEGORIES){
 const pixel=engine.generate({category:id,seed:0}),repeat=engine.generate({category:id,seed:0}),variant=engine.generate({category:id,seed:1});
 assert.deepEqual(pixel,repeat);
 assert(pixel.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 assert(pixel.some((v,i)=>Math.abs(v-variant[i])>.02));
 for(const palette of Object.keys(VISION_PALETTES)){
  const rgba=colorizeVision(pixel,palette);assert.equal(rgba.length,4096);assert(rgba.every((v,i)=>i%4!==3||v===255));
 }
}
assert.throws(()=>engine.generate({category:"unknown",seed:1}));assert.throws(()=>engine.generate({category:"mar",seed:-1}));
assert.throws(()=>parseVisionMini({version:9}));
assert(evaluation.quantized_mse<evaluation.category_mean_mse*.7,"Model must beat category-average baseline by >=30%");
assert(evaluation.nearest_category_accuracy>=.90);
assert(evaluation.checkpoint_bytes<2_000_000);
console.log("Nexus Vision Mini: Python/JS parity, deterministic seeds, categories, palettes, invalid input and held-out gate passed.");
