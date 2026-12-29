// Local demo emulators only. No production credentials, users or data.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const base="http://localhost:9198";
const root=path.resolve("dist-firebase");
const sdk=process.env.FIREBASE_SDK_DIR;
const email="sync-"+Date.now()+"@example.invalid";
async function pageFor(browser,create){
 const p=await browser.newPage({serviceWorkers:"block",permissions:["local-network-access"]});
 p.setDefaultTimeout(15000);
 p.on("dialog",d=>d.accept());
 p.on("requestfailed",r=>console.log(new URL(r.url()).origin,r.failure()));
 p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(-280));});
 p.on("pageerror",e=>console.error(e.message));
 await p.route("**/*",async route=>{
   const u=new URL(route.request().url());
    if(u.origin==="http://127.0.0.1:9199"){const req=route.request(),headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};if(req.method()==="OPTIONS")return route.fulfill({status:204,headers,body:""});try{const r=await fetch(u,{method:req.method(),headers:{"Content-Type":req.headers()["content-type"]||"application/json"},body:req.postData()||undefined});return route.fulfill({status:r.status,headers:{...headers,"Content-Type":"application/json"},body:await r.text()});}catch(e){console.error("Local emulator request failed:",u.pathname,e.message);return route.abort();}}
   if(u.hostname==="127.0.0.1"&&["8081","9199","9000"].includes(u.port))return route.continue();
   if(u.hostname==="www.gstatic.com"&&u.pathname.startsWith("/firebasejs/13.5.0/")){
     const file=path.join(sdk,path.basename(u.pathname));
     return route.fulfill({path:file,contentType:"text/javascript",headers:{"Access-Control-Allow-Origin":"*"}});
   }
   if(u.origin!==base)return route.abort();
   if(u.pathname==="/__/firebase/init.json")return route.fulfill({json:{
     projectId:"demo-nexus-ai",apiKey:"demo",appId:"1:123:web:demo",authDomain:"localhost",
     databaseURL:"https://demo-nexus-ai.firebaseio.com"}});
   const file=path.resolve(root,u.pathname.slice(1)||"index.html");
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
   if(!file.endsWith(".mjs"))return route.fulfill({path:file});
   let body=fs.readFileSync(file,"utf8");
   if(file.endsWith("chat.mjs"))body=body.replace(/const hosted=.*?;/,"const hosted=true;");
   if(file.endsWith("cloud.mjs"))body=body.replace("await a.authStateReady();",`
    auth.connectAuthEmulator(a,"http://127.0.0.1:9199",{disableWarnings:true});
    fs.connectFirestoreEmulator(f,"127.0.0.1",8081);
    db.connectDatabaseEmulator(d,"127.0.0.1",9000);
    await a.authStateReady();`);
   return route.fulfill({body,contentType:"text/javascript"});
 });
 await p.goto(base);
 await p.getByText("Continuar como invitado",{exact:true}).click();
 await p.evaluate(async([email,create])=>{
   const api=await import("./cloud.mjs?v=19");
   await api.emailLogin(email,"Demo-local-87654",create);
 },[email,create]);
 await p.locator("#sync-state").click();
 await p.getByText("Activar sincronización",{exact:true}).click();
 await p.keyboard.press("Escape");
 await p.keyboard.press("Escape");
 await p.waitForFunction(()=>document.querySelector("#sync-state").textContent==="Sincronizado");
 return p;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const a=await pageFor(browser,true);
  const b=await pageFor(browser,false);
  await a.fill("#prompt","12+8");
  await a.click("#send");
  await b.locator("#chat-list").getByText("12+8",{exact:true}).waitFor({state:"attached"});
  await b.reload();
  await b.waitForFunction(()=>document.querySelector("#sync-state").textContent==="Sincronizado");
  assert.equal(await b.locator("#chat-list").getByText("12+8",{exact:true}).count(),1);
  await b.waitForFunction(async()=> (await (await import("./cloud.mjs?v=19")).activeConnections()).length>=2);
  await b.evaluate(async()=> (await import("./cloud.mjs?v=19")).logout());
  await b.waitForFunction(()=>document.querySelector("#sync-state").hidden);
  await a.waitForFunction(async()=> (await (await import("./cloud.mjs?v=19")).activeConnections()).length===1);
  console.log("Auth, cierre de sesión, Firestore entre dos navegadores, recarga y presencia RTDB aprobados");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
