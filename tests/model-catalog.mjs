import assert from "node:assert/strict";
import {MODEL_CATALOG,DEFAULT_MODEL_ID,lookupModel,selectableModel,resolveModel,generationOptions,modelDisplayName,createModelSelector} from "../browser/model-catalog.mjs";
assert.equal(new Set(MODEL_CATALOG.map(e=>e.id)).size,MODEL_CATALOG.length);
assert.equal(DEFAULT_MODEL_ID,"nexus-mini");
assert.equal(lookupModel(DEFAULT_MODEL_ID).parameters,203968);
assert.equal(resolveModel("unknown").id,DEFAULT_MODEL_ID);
assert.equal(resolveModel("nexus-6-1").id,"nexus-6-1");
for(const id of ["nexus-codex","nexus-vision-mini","nexus-vision-pro","nexus-live-whisper","meta","unknown"]){
 assert.equal(selectableModel(id),false);
 assert.equal(modelDisplayName(id),"Nexus Mini");
}
assert.equal(selectableModel("nexus-creative"),true);
assert.deepEqual(generationOptions("nexus-mini"),{engine:"nexus-mini",sample:false});
assert.deepEqual(generationOptions("nexus-mini",{regenerate:true}),{engine:"nexus-mini",sample:true});
assert.deepEqual(generationOptions("nexus-creative"),{engine:"nexus-mini",sample:true});
assert.deepEqual(generationOptions("nexus-6-1"),{engine:"local-model",sample:false});
assert.equal(lookupModel("nexus-mini").kind,"model");
assert.equal(lookupModel("nexus-creative").kind,"mode");
// Simple DOM fixture: callbacks are wired for valid models and editor only.
class Node{
 constructor(tag){this.tag=tag;this.attrs={};this.children=[];this.dataset={};this.handlers={};}
 setAttribute(k,v){this.attrs[k]=v;}
 append(...nodes){this.children.push(...nodes);}
 addEventListener(k,fn){this.handlers[k]=fn;}
}
const doc={createElement:t=>new Node(t)},walk=(t)=>[t,...t.children.flatMap(walk)];let selected=[],codex=0,vision=0;
const root=createModelSelector({selected:"nexus-creative",onSelect:id=>selected.push(id),onCodex:()=>codex++,onVision:()=>vision++,document:doc});
const rows=Object.fromEntries(walk(root).filter(n=>n.dataset.model).map(n=>[n.dataset.model,n]));
assert.equal(rows["nexus-creative"].attrs["aria-pressed"],"true");
assert.equal(rows["nexus-mini"].attrs["aria-pressed"],"false");
rows["nexus-mini"].handlers.click();assert.deepEqual(selected,["nexus-mini"]);
rows["nexus-codex"].handlers.click();assert.equal(codex,1);rows["nexus-vision-mini"].handlers.click();assert.equal(vision,1);
for(const id of ["nexus-6-1","galact-1-2-pro","nexus-astrion"]){assert.equal(rows[id].tag,"button");assert.equal(rows[id].attrs["aria-pressed"],"false");assert.equal(lookupModel(id).kind,"external");rows[id].handlers.click();assert.equal(selected.at(-1),id);}
console.log("Modelo propio, modos, perfiles externos y callbacks: aprobados.");
