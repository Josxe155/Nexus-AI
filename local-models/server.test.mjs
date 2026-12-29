import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {createModelServer} from "./server.mjs";
const allowed="https://nexus-ia-web.web.app",key="nexus_models_test_"+'a'.repeat(32);
const auth={Authorization:"Bearer "+key,Origin:allowed};
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iWc8AAAAASUVORK5CYII=","base64");
test("loopback security, verified installed models and NDJSON routing",async()=>{
 let actual=[],images=0,voices=0;
 const m=createModelServer({key,statusAdapters:{llm:()=>({available:true,path:"secret-path"}),vision:()=>({available:true}),image:()=>({available:true}),voice:()=>({available:true})},
 adapters:{llm:async options=>{actual.push(options.modelId);options.onToken("una");options.onToken("una respuesta");return "una respuesta";},image:async()=>{images++;return {data:png,seed:12,width:512,height:512,model:"test-fixture"};},voice:async()=>{voices++;return {text:"texto de prueba",model:"test-fixture",language:"es"};}}});
 const address=await m.listen(0),base="http://127.0.0.1:"+address.port;
 const post=(path,data,headers=auth)=>fetch(base+path,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(data)});
 try{
  assert.equal(address.address,"127.0.0.1");
  assert.equal((await fetch(base+"/v1/models")).status,401);
  assert.equal((await fetch(base+"/v1/models",{headers:{...auth,Origin:"https://evil.invalid"}})).status,403);
  const hostStatus=await new Promise((ok,fail)=>{const r=http.get(base+"/v1/models",{headers:{...auth,Host:"evil.invalid:"+address.port}},res=>{res.resume();ok(res.statusCode);});r.on("error",fail);});assert.equal(hostStatus,403);
  const pre=await fetch(base+"/v1/chat",{method:"OPTIONS",headers:{Origin:allowed,"Access-Control-Request-Private-Network":"true"}});assert.equal(pre.status,204);assert.equal(pre.headers.get("Access-Control-Allow-Origin"),allowed);assert.equal(pre.headers.get("Access-Control-Allow-Private-Network"),"true");
  const list=await (await fetch(base+"/v1/models",{headers:auth})).json();assert.equal(list.runtime,"nexus-local-models");assert.equal(list.data.length,6);assert(!JSON.stringify(list).includes("secret-path"));
  assert.equal((await post("/v1/chat",{model:"unknown",messages:[{role:"user",content:"test"}]})).status,400);
  assert.equal((await post("/v1/chat",{model:"nexus-6-1",messages:[{role:"system",content:"tamper"}]})).status,400);
  for(const model of ["nexus-6-1","galact-1-2-pro","nexus-astrion"]){
   const r=await post("/v1/chat",{model,messages:[{role:"user",content:"Hola"}]});assert.equal(r.status,200);const rows=(await r.text()).trim().split("\n").map(JSON.parse);assert.equal(rows.findLast(x=>x.type==="done").answer,"una respuesta");assert.equal(rows.filter(x=>x.type==="token").length,2);
  }
  assert.deepEqual(actual,["nexus-6-1","galact-1-2-pro","nexus-astrion"]);
  const analyzed=await post("/v1/analyze-image",{prompt:"Describe",image:png.toString("base64")});assert.equal(analyzed.status,200);assert.match(await analyzed.text(),/una respuesta/);
  assert.equal((await post("/v1/analyze-image",{prompt:"Describe",image:"INVALID"})).status,400);
  const img=await (await post("/v1/image",{prompt:"montaña"})).json();assert.equal(img.image,png.toString("base64"));assert.equal(images,1);
  const asr=await (await fetch(base+"/v1/voice",{method:"POST",headers:{...auth,"Content-Type":"audio/wav"},body:"fixture"})).json();assert.equal(asr.text,"texto de prueba");assert.equal(voices,1);
  assert.equal((await post("/v1/image",{prompt:""})).status,400);
 }finally{await m.close();}
});
test("uninstalled external model never simulates inference",async()=>{
 const m=createModelServer({key,statusAdapters:{llm:()=>({available:false}),image:()=>({available:false}),voice:()=>({available:false})},adapters:{llm:()=>assert.fail("never"),image:()=>assert.fail("never"),voice:()=>assert.fail("never")}});
 try{const a=await m.listen(0);const r=await fetch("http://127.0.0.1:"+a.port+"/v1/chat",{method:"POST",headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify({model:"nexus-6-1",messages:[{role:"user",content:"Hola"}]})});assert.equal(r.status,409);}finally{await m.close();}
});

test("install route: authentication, allowlist, license and progress",async()=>{
 const calls=[];
 const engine=createModelServer({key,statusAdapters:{llm:()=>({available:false}),image:()=>({available:false}),voice:()=>({available:false})},adapters:{install:async({id,acceptLicense,onStatus})=>{calls.push({id,acceptLicense});onStatus("Descargando: 50 %");return "Pesos verificados e instalados.";}}});
 try{
  const addr=await engine.listen(0),base="http://127.0.0.1:"+addr.port;
  const post=(data,headers=auth)=>fetch(base+"/v1/install",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(data)});
  assert.equal((await post({model:"nexus-astrion"},{})).status,401);
  assert.equal((await post({model:"nexus-astrion",url:"https://evil.invalid"})).status,400);
  assert.equal((await post({model:"../../bin/sh"})).status,400);
  assert.equal((await post({model:"nexus-vision-pro",acceptLicense:false})).status,400);
  const r=await post({model:"nexus-astrion"});assert.equal(r.status,200);
  const data=(await r.text()).trim().split("\n").map(JSON.parse);assert.equal(data[0].type,"status");assert.equal(data.at(-1).type,"done");
  const img=await post({model:"nexus-vision-pro",acceptLicense:true});assert.equal(img.status,200);await img.text();
  assert.deepEqual(calls,[{id:"nexus-astrion",acceptLicense:false},{id:"nexus-vision-pro",acceptLicense:true}]);
 }finally{await engine.close();}
});
