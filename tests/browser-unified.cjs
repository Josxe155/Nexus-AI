const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const root=path.resolve(__dirname,"../dist-firebase");
const server=http.createServer((req,res)=>{const u=new URL(req.url,"http://localhost"),p=path.join(root,u.pathname==="/"?"/index.html":u.pathname);if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);return res.end();}const mime={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".wasm":"application/wasm"}[path.extname(p)]||"application/octet-stream";res.writeHead(200,{"Content-Type":mime});fs.createReadStream(p).pipe(res);});
(async()=>{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
 try{
  for(const width of [390,1280]){
   const p=await b.newPage({viewport:{width,height:844},serviceWorkers:"block"});p.setDefaultTimeout(10000);
   await p.addInitScript(()=>{localStorage.removeItem("nexus-unified-install-v1");Object.defineProperty(navigator,"deviceMemory",{value:2,configurable:true});});
   await p.route("**/unified-worker.mjs?v=22",r=>r.fulfill({contentType:"text/javascript",body:`onmessage=({data})=>{if(data.type==="load"){postMessage({type:"progress",loaded:341336150,total:3413361504});setTimeout(()=>postMessage({type:"ready"}),250);}else if(data.type==="ask"){postMessage({type:"token",id:data.id,value:"Respuesta"});postMessage({type:"done",id:data.id,answer:data.image?"Círculo rojo (fixture)":"Respuesta de prueba"});}}`}));
   await p.goto("http://127.0.0.1:"+server.address().port);
   await p.locator("#model-install-start").waitFor({state:"visible"});assert.equal(await p.locator("#model-label").textContent(),"Nexus AI");
   await p.locator("#model-install-start").click();await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");assert(await p.locator("#model-install").isHidden());
   await p.locator("#prompt").fill("Hola Nexus");await p.locator("#send").click();await p.getByText("Respuesta de prueba",{exact:true}).waitFor();
   await p.locator("#model-info").click();const d=p.locator("#nexus-screen");await d.getByRole("heading",{name:"Nexus AI",exact:true}).waitFor();assert.equal(await d.locator("[data-model]").count(),0);
   const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC","base64");await d.getByLabel("Imagen para Nexus AI").setInputFiles({name:"sample.png",mimeType:"image/png",buffer:png});await d.getByRole("button",{name:"Analizar imagen"}).click();await p.getByText("Círculo rojo (fixture)",{exact:true}).waitFor();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert(!(await p.evaluate(()=>Object.values(localStorage).some(s=>s.includes("data:image/png;base64")))));
   console.log(width+" px: instalador integrado, modelo único, texto, análisis de imagen y privacidad (fixture de protocolo)");
   await p.close();
  }
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
