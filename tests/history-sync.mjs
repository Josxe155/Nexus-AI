import assert from "node:assert/strict";
import {initializeTestEnvironment} from "@firebase/rules-unit-testing";
import * as fs from "firebase/firestore";
import {readFile} from "node:fs/promises";
import {historySync} from "../browser/history-sync.mjs";
import {validateHistory} from "../browser/cloud.mjs";

const env=await initializeTestEnvironment({projectId:"demo-nexus-ai",firestore:{rules:await readFile("firestore.rules","utf8")}});
const uid="sync-"+Date.now();
const clients=[];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function wait(test){
  for(let i=0;i<100;i++){if(test())return;await pause(100);}
  throw Error("Timeout: "+test+" "+clients.map(c=>c.status).join(","));
}
function device(){
  const map=new Map();
  const c={a:{currentUser:{uid}},f:env.authenticatedContext(uid).firestore(),fs,
    history:{chats:[],currentId:null}};
  c.sync=historySync({
    read:()=>c.history,restore:h=>{c.history=h;},locked:()=>!!c.lock,
    notify:m=>{c.status=m;},
    store:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
  });
  c.sync.change(uid);
  c.edit=title=>{
    c.history={chats:[{id:"one",title,created:10,turns:[]}],currentId:"one"};
    c.sync.changed();
  };
  clients.push(c);
  return c;
}
try{
  const a=device(),b=device();
  a.edit("Inicio");
  await a.sync.start(a,validateHistory);
  assert(!a.sync.enabled());
  await a.sync.start(a,validateHistory,true);
  await wait(()=>a.status==="Sincronizado");
  await b.sync.start(b,validateHistory,true);
  await wait(()=>b.history.chats[0]?.title==="Inicio");
  a.edit("Nuevo");
  await wait(()=>b.history.chats[0]?.title==="Nuevo");
  b.lock=true;
  b.edit("Local");
  a.edit("Remoto");
  await wait(()=>a.status==="Sincronizado");
  b.lock=false;
  await wait(()=>!b.sync.enabled());
  assert.equal(b.history.chats[0].title,"Local");
  assert.match(b.status,/Conflicto/);
  a.edit("No guardar");
  a.sync.change(null);
  await pause(1000);
  const doc=fs.doc(a.f,"users",uid,"private","history");
  assert.equal(JSON.parse((await fs.getDocFromServer(doc)).data().payload).chats[0].title,"Remoto");
  a.history={chats:[],currentId:null};
  a.sync.change(uid);
  await a.sync.start(a,validateHistory);
  await wait(()=>a.status==="Sincronizado");
  assert.equal(JSON.parse((await fs.getDocFromServer(doc)).data().payload).chats.length,0);
  await fs.deleteDoc(doc);
  await wait(()=>!a.sync.enabled());
  console.log("Opt-in, copia, restauración, propagación, conflicto, salida y borrado aprobados");
}finally{
  for(const c of clients)c.sync.change(null);
  await env.cleanup();
}
