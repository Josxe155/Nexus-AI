// Real Firebase 13.5 browser Auth against a local demo-project emulator.
// Test-only routes isolate all external network and stub database/Firestore.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const origin="http://localhost:9198",emulator="http://127.0.0.1:9199",sdk=process.env.FIREBASE_SDK_DIR;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),"nexus-auth-profile-")),root=path.resolve("dist-firebase");
const stubs={
 "firebase-firestore.js":"export function getFirestore(){return {}}",
 "firebase-database.js":"export function getDatabase(){return {}};export function ref(){return {}};export function push(){return {}};export function onValue(){return ()=>{}};export async function remove(){};export function onDisconnect(){return {remove:async()=>{},cancel:async()=>{}}}"
};
const launch=async(legacy=false)=>{const c=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"],serviceWorkers:"block",viewport:{width:1100,height:750}});
await c.route("**/*",async route=>{
 const u=new URL(route.request().url());
 if(u.origin===emulator){const req=route.request(),headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};if(req.method()==="OPTIONS")return route.fulfill({status:204,headers,body:""});try{const r=await fetch(u,{method:req.method(),headers:{"Content-Type":req.headers()["content-type"]||"application/json"},body:req.postData()||undefined});return route.fulfill({status:r.status,headers:{...headers,"Content-Type":"application/json"},body:await r.text()});}catch(e){console.error("Local emulator request failed:",u.pathname,e.message);return route.abort();}}
 if(u.hostname==="www.gstatic.com"&&u.pathname.startsWith("/firebasejs/13.5.0/")){
  const n=path.basename(u.pathname);const f=path.join(sdk,n);
  const body=stubs[n]??(fs.existsSync(f)?fs.readFileSync(f):null);
  if(body===null)return route.abort();
  return route.fulfill({contentType:"text/javascript",headers:{"Access-Control-Allow-Origin":"*"},body});
 }
 if(u.origin!==origin)return route.abort();
 if(u.pathname==="/__/firebase/init.json")return route.fulfill({contentType:"application/json",body:JSON.stringify({apiKey:"demo-api-key",appId:"1:123:web:demo",authDomain:"nexus-session-test.web.app",projectId:"demo-nexus-session",databaseURL:"https://demo-nexus-session.firebaseio.com"})});
 const file=path.resolve(root,u.pathname.slice(1)||"index.html");
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:"missing"});
 const contentType=file.endsWith(".mjs")||file.endsWith(".js")?"text/javascript":file.endsWith(".html")?"text/html":file.endsWith(".css")?"text/css":file.endsWith(".json")?"application/json":file.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
 let body=fs.readFileSync(file);
 if(file.endsWith("chat.mjs"))body=body.toString().replace(/const hosted=.*?;/,"const hosted=true;");
 if(file.endsWith("cloud.mjs")){body=body.toString();if(legacy)body=body.replace(/const a=auth.initializeAuth\(instance,.*?\);/,"const a=auth.getAuth(instance);");body=body.replace("await a.authStateReady();",'auth.connectAuthEmulator(a,"'+emulator+'",{disableWarnings:true});await a.authStateReady();');}
 return route.fulfill({contentType,body});
});return c;};
const marker=async(p,value)=>p.waitForFunction(v=>(localStorage.getItem("nexus-auth-used")==="1")===v,value);
const state=async p=>p.evaluate(async()=>{const c=await (await import("./cloud.mjs?v=14")).connect();return c.a.currentUser?.uid||null;});
(async()=>{assert(sdk,"Set FIREBASE_SDK_DIR to npm firebase@13.5.0");let c,p;
try{
 c=await launch();p=c.pages()[0]||await c.newPage();await p.goto(origin);await p.getByRole("button",{name:"Continuar como invitado"}).waitFor();await p.getByRole("button",{name:"Continuar como invitado"}).click();
 const uid=await p.evaluate(async()=>{const m=await import("./cloud.mjs?v=14");const u=await m.emailLogin("session-test-"+Date.now()+"@example.invalid","EphemeralPassword-2026",true);return u.uid;});assert(uid);await marker(p,true);console.log("1/6 Firebase sign-in and LOCAL persistence");
 await p.evaluate(()=>localStorage.removeItem("nexus-auth-used"));await p.reload();await marker(p,true);assert.equal(await state(p),uid);assert.equal(await p.getByRole("button",{name:"Continuar con Google"}).count(),0);console.log("2/6 reload and missing app marker");
 await c.close();c=await launch();p=c.pages()[0]||await c.newPage();await p.goto(origin);await marker(p,true);assert.equal(await state(p),uid);console.log("3/6 browser closed and reopened");
 const other=await c.newPage();await other.goto(origin);await marker(other,true);assert.equal(await state(other),uid);await p.evaluate(async()=>{const m=await import("./cloud.mjs?v=14");await m.logout();});await marker(p,false);await marker(other,false);for(let attempt=0;attempt<30&&await state(other)!==null;attempt++)await new Promise(r=>setTimeout(r,200));assert.equal(await state(other),null);await other.reload();assert.equal(await state(other),null);console.log("4/6 logout synchronizes across tabs and reload");
 await p.evaluate(async()=>{const m=await import("./cloud.mjs?v=14");await m.emailLogin("clear-test-"+Date.now()+"@example.invalid","EphemeralPassword-2026",true);});await marker(p,true);
 const cdp=await c.newCDPSession(p);await cdp.send("Storage.clearDataForOrigin",{origin,storageTypes:"all"});await c.close();c=await launch();p=c.pages()[0]||await c.newPage();await p.goto(origin);await p.getByRole("button",{name:"Continuar como invitado"}).waitFor();assert.equal(await state(p),null);console.log("5/6 clearing site data removes session");
 await c.close();c=await launch(true);p=c.pages()[0]||await c.newPage();await p.goto(origin);const legacyUid=await p.evaluate(async()=>{const m=await import("./cloud.mjs?v=14");return (await m.emailLogin("legacy-"+Date.now()+"@example.invalid","EphemeralPassword-2026",true)).uid;});assert(legacyUid);await marker(p,true);await c.close();c=await launch();p=c.pages()[0]||await c.newPage();await p.goto(origin);await marker(p,true);assert.equal(await state(p),legacyUid);console.log("6/6 existing default-persistence session migrates without signing in again");
 }finally{await c?.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
