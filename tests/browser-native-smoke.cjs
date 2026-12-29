const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const {createModelServer}=await import(process.cwd()+"/local-models/server.mjs");
 const server=createModelServer();
 await server.listen();
 let b;
 try{
  b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
  const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});p.setDefaultTimeout(250000);
  await p.goto("http://127.0.0.1:8766/");await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");
  await p.locator("#model-info").click();const d=p.locator("#nexus-screen");
  await d.getByLabel("Clave del motor local").fill(server.key);await d.getByRole("button",{name:"Conectar motor local",exact:true}).click();
  await d.getByText(/Motor conectado a este navegador/).waitFor();
  await d.locator('[data-model="nexus-6-1"]').click();await p.waitForFunction(()=>document.querySelector("#model-label").textContent==="Nexus 6.1");
  await p.locator("#prompt").fill("¿Cuál es la capital de Ecuador? Responde solo con el nombre de la ciudad.");const start=Date.now();await p.locator("#send").click();
  await p.waitForFunction(()=>document.documentElement.dataset.generating==="false"&&document.querySelector(".message.assistant .bubble"));
  const answer=await p.locator(".message.assistant .bubble").last().textContent();assert.match(answer,/Quito/i);
  console.log("REAL BROWSER -> COMPANION -> QWEN 4B CPU:",answer,"elapsed ms",Date.now()-start);
 }finally{if(b)await b.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
