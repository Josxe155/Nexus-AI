const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{
 const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
 for(const [width,height] of [[320,640],[390,844],[768,1024],[1280,900],[1440,900]]){
  const c=await b.newContext({viewport:{width,height},serviceWorkers:"block"});const p=await c.newPage();let gh=0;const errors=[];
  p.on("pageerror",e=>{if(!e.message.includes("Service worker is disabled"))errors.push(e.message)});
  await p.addInitScript(()=>{
   let turns=0;
   const synth={getVoices:()=>[{localService:true,lang:"es-ES",voiceURI:"test",name:"Test local"}],cancel(){},speak(u){window.__spoken=u.text;setTimeout(()=>u.onend?.(),100)}};
   class R{static async available(){return "available"}start(){if(turns++===0)setTimeout(()=>this.onresult?.({resultIndex:0,results:[[{transcript:"12+8"}]]}),50)}abort(){}}
   Object.defineProperty(window,"SpeechRecognition",{value:R,configurable:true});
   Object.defineProperty(window,"speechSynthesis",{value:synth,configurable:true});
   Object.defineProperty(window,"SpeechSynthesisUtterance",{value:class{constructor(text){this.text=text}},configurable:true});
   Object.defineProperty(navigator.mediaDevices,"getDisplayMedia",{value:async()=>{const cv=document.createElement("canvas");cv.width=160;cv.height=100;cv.getContext("2d").fillRect(0,0,160,100);const stream=cv.captureStream(10);window.__track=stream.getVideoTracks()[0];return stream;}});
  });
  await c.route("**/*",route=>{
   const u=new URL(route.request().url());
   if(u.hostname==="api.github.com"){gh++;return route.fulfill({contentType:"application/json",body:JSON.stringify({private:false,full_name:"example/project",description:"Public test repository",language:"JavaScript",stargazers_count:2,forks_count:1})});}
   if(u.hostname!=="nexus-test.invalid")return route.abort();
   const n=u.pathname.slice(1)||"index.html",f=path.resolve("dist-firebase",n);
   if(!f.startsWith(path.resolve("dist-firebase")+path.sep)||!fs.existsSync(f))return route.fulfill({status:404,body:"missing"});
   const type=/\.(mjs|js)$/.test(n)?"text/javascript":n.endsWith(".html")?"text/html":n.endsWith(".css")?"text/css":n.endsWith(".json")?"application/json":n.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
   return route.fulfill({contentType:type,body:fs.readFileSync(f)});
  });
  await p.goto("https://nexus-test.invalid/");await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");
  const s=p.locator("#nexus-screen");
  async function fit(label){const a=await s.evaluate(e=>{const r=e.getBoundingClientRect(),b=e.querySelector(".screen-body");return [r.right<=innerWidth+1,r.bottom<=innerHeight+1,b.scrollWidth<=b.clientWidth+1]});assert(a.every(Boolean),label+" "+a);}
  const choose=label=>s.getByRole("button",{name:label,exact:true}).click();
  async function tools(label){await p.locator("#plus").click();await p.locator("#dialog").getByRole("button",{name:label,exact:true}).click();}
  const text="El agua cubre gran parte de la Tierra. El agua permite la vida. Los océanos contienen agua salada. La lluvia aporta agua dulce. El agua cambia de estado con la temperatura.";
  await p.locator("#prompt").fill("Resume el siguiente texto: "+text);
  await p.locator("#send").click();await p.getByText("Resumen extractivo",{exact:true}).waitFor();
  assert((await p.locator(".assistant .bubble").last().textContent()).includes("agua"));
  await p.getByRole("button",{name:"Abrir respuesta en Canvas"}).click();await s.getByLabel("Editor de documento").waitFor();await fit("Canvas chat");
  await s.getByLabel("Editor de documento").fill("Documento Nexus de prueba");await choose("Volver");await choose("Volver");
  await tools("Abrir Canvas");assert.equal(await s.getByLabel("Editor de documento").inputValue(),"Documento Nexus de prueba");await fit("Canvas draft");await choose("Volver");await choose("Volver");
  await tools("Resumir texto o chat");await s.getByLabel("Texto original").fill(text);await choose("Crear resumen");await s.getByText("Resumen preparado.").waitFor();await fit("Resumen");await choose("Abrir en Canvas");await s.getByLabel("Editor de documento").waitFor();assert((await s.getByLabel("Editor de documento").inputValue()).includes("agua"));await choose("Volver");await choose("Volver");
  await tools("Crear imágenes");await s.getByRole("img",{name:"Vista previa de tu gráfico"}).waitFor();await fit("Imagen");const download=p.waitForEvent("download");await choose("Descargar PNG");assert.equal((await download).suggestedFilename(),"Nexus-imagen.png");await choose("Volver");await choose("Volver");await choose("Volver");
  await tools("Programación");await s.getByLabel("Editor de código").fill('console.log(7*6)');await choose("Ejecutar");await s.locator(".studio-console").getByText("42",{exact:true}).waitFor();await fit("Código");await choose("Volver");await choose("Volver");
  await tools("Complementos");await fit("Integraciones");assert.equal(gh,0);await s.getByLabel("Repositorio público de GitHub").fill("example/project");await choose("Consultar");await s.getByText("Public test repository").waitFor();assert.equal(gh,1);await choose("Volver");
  await choose("API y desarrolladores");await s.getByText("API local · CPU",{exact:true}).waitFor();await fit("API");await choose("Volver");await choose("Volver");
  await tools("Compartir pantalla / llamada");await fit("Next");await choose("Iniciar llamada");await s.getByText("Nexus Live: 12 + 8 = 20.",{exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.__spoken),"12 + 8 = 20.");await choose("Finalizar llamada");
  await choose("Compartir pantalla");await s.getByText("Compartiendo solo en esta vista previa local.").waitFor();await choose("Volver");await p.waitForFunction(()=>window.__track?.readyState==="ended");
  assert.equal(errors.length,0,errors.join(";"));
  console.log(width+"x"+height+" resumen-chat, Canvas, PNG, JS, integración, API y voz/pantalla (simuladas) aprobados");await c.close();
 }
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
