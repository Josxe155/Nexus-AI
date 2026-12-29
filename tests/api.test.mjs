import {test} from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {createLocalApi,createApiKey} from "../api/server.mjs";
import {normalizeRepo} from "../browser/integration-tools.mjs";

async function withApi(options,fn){
 const api=await createLocalApi(options);const addr=await api.listen(0);
 const base="http://127.0.0.1:"+addr.port;
 const auth={Authorization:"Bearer "+api.apiKey};
 const post=(body,headers={})=>fetch(base+"/v1/chat",{method:"POST",headers:{...auth,"Content-Type":"application/json",...headers},body:typeof body==="string"?body:JSON.stringify(body)});
 try{await fn({api,base,auth,post,addr});}finally{await api.close();}
}

test("API keys have 256 random bits and reject low-entropy or invalid syntax",async()=>{
 const a=createApiKey(),b=createApiKey();
 assert.match(a,/^nexus_local_[A-Za-z0-9_-]{43}$/);assert.notEqual(a,b);
 await assert.rejects(()=>createLocalApi({apiKey:"short"}),/NEXUS_API_KEY/);
 await assert.rejects(()=>createLocalApi({apiKey:".".repeat(50)}),/NEXUS_API_KEY/);
});
test("actual CPU model endpoint, authenticated request, arithmetic and known model answer",async()=>{
 await withApi({},async({base,auth,post,addr})=>{
  assert.equal(addr.address,"127.0.0.1");
  const denied=await fetch(base+"/v1/models");assert.equal(denied.status,401);
  const bad=await fetch(base+"/v1/models",{headers:{Authorization:"Bearer wrong"}});assert.equal(bad.status,401);
  const r=await fetch(base+"/v1/models",{headers:auth});assert.equal(r.status,200);
  assert.equal(r.headers.get("cache-control"),"no-store");
  assert.equal(r.headers.get("access-control-allow-origin"),null);
  const info=(await r.json()).data[0];
  assert.equal(info.parameters,203968);assert.equal(info.context_tokens,96);assert.equal(info.execution,"local-cpu");assert.equal(info.experimental,true);
  const math=await post({message:"¿Cuánto es 2 + 3?"});assert.equal(math.status,200);
  const calc=await math.json();assert.equal(calc.tool,"Cálculo");assert.match(calc.answer,/= 5\./);
  const know=await post({message:"¿Quién eres?"});assert.equal(know.status,200);
  const body=await know.json();assert.equal(body.status,"done");assert.match(body.answer,/Nexus AI/i);assert.equal(body.tool,undefined);
 });
});
test("origin and forged Host are rejected",async()=>{
 await withApi({},async({base,auth,addr})=>{
  const r=await fetch(base+"/v1/models",{headers:{...auth,Origin:"https://nexus-ia-web.web.app"}});assert.equal(r.status,403);
  const status=await new Promise((resolve,reject)=>{
   const req=http.get({hostname:"127.0.0.1",port:addr.port,path:"/v1/models",headers:{...auth,Host:"evil.invalid:"+addr.port}},res=>{res.resume();res.on("end",()=>resolve(res.statusCode));});req.on("error",reject);
  });
  assert.equal(status,403);
 });
});
test("body validation, unsupported media, bounds and context checks",async()=>{
 await withApi({},async({post,base,auth})=>{
  assert.equal((await post("{")).status,400);
  assert.equal((await post({message:""})).status,400);
  assert.equal((await post({message:"Hola",sample:1})).status,400);
  assert.equal((await post({message:"Hola",history:[{role:"assistant",content:"hola"}]})).status,400);
  assert.equal((await post({message:"Hola",history:[{role:"assistant",content:"hola"},{role:"user",content:"a"}]})).status,400);
  assert.equal((await post({message:"a".repeat(1001)})).status,400);
  assert.equal((await post({message:"a ".repeat(350)})).status,422);
  assert.equal((await post({message:"a".repeat(17000)})).status,413);
  assert.equal((await post({message:"Hola"},{"Content-Type":"text/plain"})).status,415);
  assert.equal((await fetch(base+"/wrong",{headers:auth})).status,404);
 });
});
test("one-request rate limit and Retry-After",async()=>{
 await withApi({limit:1},async({post})=>{
  assert.equal((await post({message:"3 + 5"})).status,200);
  const limited=await post({message:"4 + 7"});
  assert.equal(limited.status,429);assert(Number(limited.headers.get("retry-after"))>0);
 });
});
test("GitHub lookup accepts only public repository identifier",()=>{
 assert.equal(normalizeRepo("  Josxe155/Nexus-AI "), "Josxe155/Nexus-AI");
 for(const v of ["https://github.com/Josxe155/Nexus-AI","owner/repo?token=secret","owner/..","owner/.","owner/-repo/path","<script>/repo","owner/repo#abc","/repo","owner//repo","owner/repo\\..","-owner/repo"])assert.equal(normalizeRepo(v),null);
});
