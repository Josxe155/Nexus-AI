const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{
 const executablePath=process.env.CHROMIUM_PATH;
 const options=executablePath?{headless:true,executablePath,args:["--no-sandbox","--disable-dev-shm-usage"]}:{headless:true};
 const browser=await chromium.launch(options);
 try{
 for(const [w,h] of [[320,640],[390,844],[768,1024],[1280,900]]){
  const context=await browser.newContext({viewport:{width:w,height:h},acceptDownloads:true});
  const page=await context.newPage();let errors=[];page.on("pageerror",e=>errors.push(e.message));
  await context.route("**/*",async route=>{
   const name=new URL(route.request().url()).pathname;
   if(name==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:16px;background:#000;color:white;font-family:system-ui}*{box-sizing:border-box}</style><link rel="stylesheet" href="/creative.css"><main></main><script type="module">import{createSummary,createImageStudio}from"/creative.mjs";window.showSummary=()=>document.querySelector("main").replaceChildren(createSummary());window.showImage=()=>document.querySelector("main").replaceChildren(createImageStudio());showSummary();</script>'});
   if(name==="/creative.mjs"||name==="/creative.css")return route.fulfill({contentType:name.endsWith("mjs")?"text/javascript":"text/css",body:fs.readFileSync(path.resolve("browser",name.slice(1)))});
   return route.abort();
  });
  await page.goto("https://creative.example.invalid/");
  const fixture="Las plantas realizan la fotosíntesis para producir azúcares. Usan luz solar, agua y dióxido de carbono. La clorofila facilita el aprovechamiento de la luz. Durante el proceso liberan oxígeno.";
  await page.getByRole("textbox",{name:"Texto original"}).fill(fixture);await page.getByLabel("Extensión").selectOption("short");
  await page.getByRole("button",{name:"Crear resumen"}).click();await page.locator(".creative-result").waitFor();
  const res=await page.locator(".creative-extract").textContent();assert(fixture.includes(res));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('input[type="file"]').setInputFiles({name:"prueba.txt",mimeType:"text/plain",buffer:Buffer.from(fixture)});
  await page.getByText("Archivo leído en este dispositivo: prueba.txt").waitFor();
  await page.getByRole("button",{name:"Crear resumen"}).click();assert(await page.locator(".creative-extract").textContent());
  const dlSummary=page.waitForEvent("download");await page.getByRole("button",{name:"Descargar TXT"}).click();const ds=await dlSummary;assert.equal(ds.suggestedFilename(),"Nexus-resumen.txt");
  assert(fixture.includes(fs.readFileSync(await ds.path(),"utf8")));
  await page.evaluate(()=>window.showImage());await page.locator(".creative-canvas").waitFor();
  const prompt=page.getByLabel("Describe tu imagen");
  await prompt.fill("Una galaxia violeta con planeta de anillos y estrellas panorámico");
  await page.getByRole("button",{name:"Crear ilustración"}).click();await page.getByText("Motivo reconocido: Universo y planetas.").waitFor();assert.equal(await page.getByLabel("Plantilla").inputValue(),"cosmos");
  const cosmic=await page.locator("canvas").evaluate(e=>e.toDataURL());
  await page.getByRole("button",{name:"Fuego",exact:true}).click();assert.equal(await page.getByLabel("Plantilla").inputValue(),"fireball");assert.notEqual(await page.locator("canvas").evaluate(e=>e.toDataURL()),cosmic);
  await prompt.fill("Olas en el mar turquesa, minimalista");await page.getByRole("button",{name:"Crear ilustración"}).click();assert.equal(await page.getByLabel("Estilo").inputValue(),"minimal");
  await prompt.fill("Gato tocando piano");await page.getByRole("button",{name:"Crear ilustración"}).click();await page.getByText("No encontré un motivo compatible.",{exact:false}).waitFor();
  await page.getByLabel("Tamaño").selectOption("portrait");await page.getByLabel("Paleta").selectOption("forest");await page.getByLabel("Título opcional").fill("Nexus AI");await page.waitForFunction(()=>document.querySelector("canvas").height===1350);
  const original=await page.locator("canvas").evaluate(e=>e.toDataURL());await page.getByRole("button",{name:"Nueva variación"}).click();const next=await page.locator("canvas").evaluate(e=>e.toDataURL());assert.notEqual(original,next);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const dlImage=page.waitForEvent("download");await page.getByRole("button",{name:"Descargar PNG"}).click();const di=await dlImage;assert.equal(di.suggestedFilename(),"Nexus-imagen.png");
  const buf=fs.readFileSync(await di.path());assert.equal(buf.toString("hex",0,8),"89504e470d0a1a0a");assert.equal(buf.readUInt32BE(16),1080);assert.equal(buf.readUInt32BE(20),1350);
  assert.deepEqual(errors,[]);console.log(w+"x"+h+" resumen, archivo, diseño y descarga PNG aprobados");await context.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
