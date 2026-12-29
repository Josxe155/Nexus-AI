const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const {createModelServer}=await import("../local-models/server.mjs");
 const key="nexus_models_browser_test_"+"a".repeat(32),calls=[];let astrionInstalled=false;
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC","base64");
 const runtime=createModelServer({key,statusAdapters:{llm:id=>({available:id!=="nexus-astrion"||astrionInstalled}),vision:()=>({available:astrionInstalled}),image:()=>({available:true}),voice:()=>({available:true})},adapters:{
  llm:async({modelId,messages,imageBytes,onToken,signal})=>{
   calls.push({modelId,messages,vision:!!imageBytes});onToken("Respuesta");
   await new Promise(resolve=>setTimeout(resolve,150));if(signal.aborted)throw Error("cancel");
   onToken("Respuesta del modelo de prueba");return "Respuesta del modelo de prueba";
  },install:async({id,onStatus})=>{assert.equal(id,"nexus-astrion");onStatus("Descargando: 50 %");await new Promise(r=>setTimeout(r,250));astrionInstalled=true;return "Pesos verificados e instalados.";},image:async()=>({data:png,width:1,height:1,seed:42,model:"fixture"}),voice:async()=>({text:"Transcripción de prueba",model:"fixture",language:"es"})
 }});
 const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
 try{
  await runtime.listen();
  for(const width of [390,1280]){
   astrionInstalled=false;
   const p=await b.newPage({viewport:{width,height:844},serviceWorkers:"block"});p.setDefaultTimeout(15000);
   try{
    await p.goto("http://127.0.0.1:8766/");await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");
    await p.locator("#model-info").click();
    let d=p.locator("#nexus-screen");
    await d.locator('[data-model="nexus-6-1"]').click();
    await d.getByText(/Conecta el motor local con la clave/).waitFor();
    await d.getByLabel("Clave del motor local").fill(key);
    await d.getByRole("button",{name:"Conectar motor local",exact:true}).click();
    await d.getByText(/Motor conectado a este navegador/).waitFor();
    await d.locator('[data-model="nexus-astrion"]').click();await d.getByText(/aún no está instalado/).waitFor();
    assert.equal(await p.locator("#model-label").textContent(),"Nexus Mini");
    await d.locator('[data-install-model="nexus-astrion"]').click();await d.getByText("Nexus Astrion instalado y disponible.",{exact:true}).waitFor();
    assert(await d.locator('[data-install-model="nexus-astrion"]').isDisabled());
    await d.locator('[data-model="nexus-6-1"]').click();await p.waitForFunction(()=>document.querySelector("#model-label").textContent==="Nexus 6.1");
    await p.locator("#prompt").fill("Explica la fotosíntesis.");await p.locator("#send").click();
    await p.getByText("Respuesta del modelo de prueba",{exact:true}).waitFor();
    assert.equal(calls.at(-1).modelId,"nexus-6-1");
    assert.equal(calls.at(-1).messages.at(-1).content,"Explica la fotosíntesis.");
    await p.locator("#model-info").click();await d.locator('[data-model="galact-1-2-pro"]').click();
    await p.waitForFunction(()=>document.querySelector("#model-label").textContent==="Galact 1.2 Pro");
    await p.locator("#prompt").fill("Escribe código Python.");await p.locator("#send").click();
    await p.waitForFunction(()=>document.documentElement.dataset.generating==="false");
    assert.equal(calls.at(-1).modelId,"galact-1-2-pro");
    await p.locator("#model-info").click();await d.locator('[data-model="nexus-astrion"]').click();
    await p.waitForFunction(()=>document.querySelector("#model-label").textContent==="Nexus Astrion");
    await p.locator("#prompt").fill("Explica una teoría.");await p.locator("#send").click();await p.waitForFunction(()=>document.documentElement.dataset.generating==="false");
    assert.equal(calls.at(-1).modelId,"nexus-astrion");
    await p.locator("#model-info").click();await d.locator('[data-model="nexus-astrion-vision"]').click();
    await d.getByLabel("Imagen para Astrion").setInputFiles({name:"sample.png",mimeType:"image/png",buffer:png});
    await d.getByRole("button",{name:"Analizar con Astrion"}).click();await d.getByText("Análisis completado.",{exact:true}).waitFor().catch(async e=>{console.log("Panel:",await d.innerText());throw e;});assert.equal(calls.at(-1).vision,true);
    await d.getByRole("button",{name:"Volver",exact:true}).click();
    await d.locator('[data-model="nexus-vision-pro"]').click();
    await d.getByLabel("Descripción de imagen").fill("Un gato en las montañas.");
    await d.getByRole("button",{name:"Generar con Stable Diffusion"}).click();
    await d.getByText(/Imagen generada · 1 × 1/).waitFor();assert(await d.getByRole("link",{name:"Descargar PNG"}).isVisible());
    assert(await p.evaluate(()=>!Object.values(localStorage).some(v=>v.includes("nexus_models_browser_test_"))));
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    console.log(width+" px: emparejamiento, bloqueo de no instalado, Nexus 6.1, Galact, Astrion texto/visión y Vision Pro aprobados (adaptadores de fixture)");
   }finally{await p.close();}
  }
 }finally{await b.close();await runtime.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
