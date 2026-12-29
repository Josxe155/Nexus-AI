const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
for(const [width,height] of [[320,640],[390,844],[768,1024],[1280,900],[1440,900]]){
 const c=await b.newContext({viewport:{width,height},serviceWorkers:"block"}),p=await c.newPage(),errors=[];let loads=0,external=0;p.on("pageerror",e=>{if(!e.message.includes("Service worker is disabled"))errors.push(e.message)});
 await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.hostname!=="nexus-test.invalid"){external++;return r.abort();}const n=u.pathname.slice(1)||"index.html",f=path.resolve("dist-firebase",n);if(n==="vision/model.json")loads++;if(!f.startsWith(path.resolve("dist-firebase")+path.sep)||!fs.existsSync(f))return r.fulfill({status:404,body:"missing"});const type=/\.(mjs|js)$/.test(n)?"text/javascript":n.endsWith(".html")?"text/html":n.endsWith(".css")?"text/css":n.endsWith(".json")?"application/json":n.endsWith(".svg")?"image/svg+xml":"application/octet-stream";return r.fulfill({contentType:type,body:fs.readFileSync(f)});});
 await p.goto("https://nexus-test.invalid/");await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");assert.equal(loads,0);
 await p.locator("#model-info").click();const d=p.locator("#nexus-screen");await d.locator('[data-model="nexus-vision-mini"]').click();assert.equal(loads,0);
 await d.getByLabel("Tipo de imagen").selectOption("planeta");await d.getByLabel("Paleta").selectOption("ember");await d.getByLabel("Semilla").fill("2027");
 await d.getByRole("button",{name:"Generar imagen con IA"}).click();const canvas=d.getByRole("img",{name:"Imagen generada por Nexus Vision Mini"});await canvas.waitFor();await d.getByText(/Imagen creada · 32 × 32/).waitFor();assert.equal(loads,1);
 const first=await canvas.evaluate(e=>e.toDataURL());assert.equal(await canvas.evaluate(e=>e.width),512);
 await d.getByLabel("Tipo de imagen").selectOption("mar");assert.equal(await d.getByRole("button",{name:"Descargar PNG"}).isEnabled(),false);await d.getByRole("button",{name:"Generar imagen con IA"}).click();await d.getByText(/Imagen creada · 32 × 32/).waitFor();assert.notEqual(await canvas.evaluate(e=>e.toDataURL()),first);assert.equal(loads,1);
 const dl=p.waitForEvent("download");await d.getByRole("button",{name:"Descargar PNG"}).click();const downloaded=await dl;const data=fs.readFileSync(await downloaded.path());assert.equal(data.readUInt32BE(16),512);assert.equal(data.readUInt32BE(20),512);assert.equal(data.subarray(1,4).toString(),"PNG");
 const fit=await d.evaluate(e=>{const r=e.getBoundingClientRect(),body=e.querySelector(".screen-body");return r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&body.scrollWidth<=body.clientWidth+1});assert(fit);assert.equal(external,0);assert.equal(errors.length,0,errors.join(";"));
 if(process.env.NEXUS_SHOTS&&width===390)await p.screenshot({path:process.env.NEXUS_SHOTS+"/nexus-vision-mobile.png"});
 console.log(width+"x"+height+" Vision Mini: carga voluntaria, inferencia, variación y PNG aprobados");await c.close();
}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
