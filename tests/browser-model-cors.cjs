const {chromium}=require("playwright"), fs=require("fs"),path=require("path"),assert=require("assert/strict");
(async()=>{
 const {createModelServer}=await import(process.cwd()+"/local-models/server.mjs");
 const runtime=createModelServer({statusAdapters:{llm:()=>({available:true}),image:()=>({available:false}),voice:()=>({available:false})},adapters:{llm:async({onToken})=>{onToken("Respuesta local");return "Respuesta local";}}});
 await runtime.listen();const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
 try{
  const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  await ctx.grantPermissions(["local-network-access"],{origin:"https://nexus-ia-web.web.app"}).catch(e=>console.log("Browser permission API:",e.message));
  await ctx.addInitScript(()=>localStorage.setItem("nexus-visited","1"));
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  p.on("requestfailed",r=>console.log("REQUEST FAILED",new URL(r.url()).origin,r.failure()?.errorText));
  await p.route("https://nexus-ia-web.web.app/**",route=>{
   const u=new URL(route.request().url()),n=u.pathname.slice(1)||"index.html",f=path.resolve("dist-firebase",n);
   if(!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:"missing"});
   const type=/\.(mjs|js)$/.test(n)?"text/javascript":n.endsWith(".html")?"text/html":n.endsWith(".css")?"text/css":n.endsWith(".json")?"application/json":n.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
   return route.fulfill({contentType:type,body:fs.readFileSync(f)});
  });
  await p.goto("https://nexus-ia-web.web.app/");await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");
  await p.locator("#model-info").click();const d=p.locator("#nexus-screen");
  await d.getByLabel("Clave del motor local").fill(runtime.key);await d.getByRole("button",{name:"Conectar motor local",exact:true}).click();
  await d.getByText(/Motor conectado a este navegador/).waitFor();
  await d.locator('[data-model="nexus-6-1"]').click();await p.waitForFunction(()=>document.querySelector("#model-label").textContent==="Nexus 6.1");
  await p.locator("#prompt").fill("Prueba navegador HTTPS");await p.locator("#send").click();await p.getByText("Respuesta local",{exact:true}).waitFor();assert.equal(await p.locator(".message.assistant .bubble").last().textContent(),"Respuesta local");
  console.log("HTTPS origin (Firebase static fixture) -> real HTTP loopback CORS -> streamed model adapter approved.");
 }finally{await b.close();await runtime.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
