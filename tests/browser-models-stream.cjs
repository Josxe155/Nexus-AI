const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
for(const [width,height] of [[320,640],[390,844],[768,1024],[1280,900],[1440,900]]){
 const c=await b.newContext({viewport:{width,height},serviceWorkers:"block"}),p=await c.newPage(), errors=[];p.on("pageerror",e=>{if(!e.message.includes("Service worker is disabled"))errors.push(e.message)});
 await p.addInitScript(()=>{
  // Controlled timing fixture. The actual model's inference is tested separately.
  class FixtureWorker {
   constructor(){setTimeout(()=>this.onmessage?.({data:{type:"ready",parameters:203968}}),40);this.jobs=[]}
   postMessage(data){
    if(data.type==="stop"&&this.id){for(const t of this.jobs)clearTimeout(t);this.jobs=[];this.onmessage?.({data:{type:"done",id:this.id,answer:"",stopped:true}});this.id=null;return;}
    if(data.type!=="ask")return;window.__lastAsk=data;this.id=data.id;
    this.jobs.push(setTimeout(()=>this.onmessage?.({data:{type:"token",id:data.id,value:"Hola"}}),200));
    this.jobs.push(setTimeout(()=>this.onmessage?.({data:{type:"token",id:data.id,value:"Hola **Nexus**"}}),1100));
    this.jobs.push(setTimeout(()=>{this.onmessage?.({data:{type:"done",id:data.id,answer:"Hola **Nexus**\n\n```js\nconsole.log(42)\n```"}});this.id=null;},1600));
   }
   terminate(){for(const t of this.jobs)clearTimeout(t);}
  }
  Object.defineProperty(window,"Worker",{value:FixtureWorker,configurable:true});
 });
 await c.route("**/*",r=>{const u=new URL(r.request().url());if(u.hostname!=="nexus-test.invalid")return r.abort();const n=u.pathname.slice(1)||"index.html",f=path.resolve("dist-firebase",n);if(!f.startsWith(path.resolve("dist-firebase")+path.sep)||!fs.existsSync(f))return r.fulfill({status:404,body:"missing"});const type=/\.(mjs|js)$/.test(n)?"text/javascript":n.endsWith(".html")?"text/html":n.endsWith(".css")?"text/css":n.endsWith(".json")?"application/json":n.endsWith(".svg")?"image/svg+xml":"application/octet-stream";return r.fulfill({contentType:type,body:fs.readFileSync(f)});});
 await p.goto("https://nexus-test.invalid/");await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");
 const d=p.locator("#nexus-screen");
 await p.getByRole("button",{name:"Escribir",exact:true}).click();await d.getByRole("heading",{name:"Canvas",exact:true}).waitFor();await d.getByRole("button",{name:"Volver",exact:true}).click();await d.getByRole("button",{name:"Volver",exact:true}).click();
 await p.getByRole("button",{name:"Programar",exact:true}).click();await d.getByRole("heading",{name:"Nexus Codex",exact:true}).waitFor();await d.getByRole("button",{name:"Volver",exact:true}).click();await d.getByRole("button",{name:"Volver",exact:true}).click();
 await p.locator("#model-info").click();await d.getByRole("heading",{name:"Seleccionar modelo"}).waitFor();await d.locator('[data-model="nexus-6-1"]').click();await d.getByText(/Conecta el motor local con la clave/).waitFor();assert.equal(await p.locator("#model-label").textContent(),"Nexus Mini");assert.equal(await d.locator('[data-model="galact-1-2-pro"]').count(),1);
 await d.locator('[data-model="nexus-creative"]').click();await p.locator("#model-label").getByText("Nexus Mini · Creativo",{exact:true}).waitFor();await p.reload();await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");assert.equal(await p.locator("#model-label").textContent(),"Nexus Mini · Creativo");
 const fit=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);assert(fit);
 await p.locator("#prompt").fill("Hola Nexus");await p.locator("#send").click();await p.locator(".typing-dots").waitFor();await p.locator(".streaming-response.has-token").waitFor();assert.equal(await p.evaluate(()=>window.__lastAsk.sample),true);assert.equal(await p.evaluate(()=>window.__lastAsk.engine),"nexus-mini");
 await p.locator(".generation-label").getByText(/Escribiendo · 1 s/).waitFor({timeout:3000});
 await p.locator(".assistant .bubble strong").getByText("Nexus",{exact:true}).waitFor();await p.locator(".message-code").getByRole("button",{name:"Copiar código"}).waitFor();assert.equal(await p.locator(".generation-label").count(),0);
 await p.locator("#model-info").click();await d.locator('[data-model="nexus-mini"]').click();
 await p.locator("#prompt").fill("Otra pregunta");await p.locator("#send").click();await p.locator(".typing-dots").waitFor();assert.equal(await p.evaluate(()=>window.__lastAsk.sample),false);
 await p.locator("#stop").click();await p.getByText("Respuesta detenida.",{exact:true}).waitFor();assert.equal(await p.locator(".generation-label").count(),0);
 assert.equal(errors.length,0,errors.join(";"));console.log(width+"x"+height+" catálogo, preferencia, escritura y parada aprobados");await c.close();
}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
