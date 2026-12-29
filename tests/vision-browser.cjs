const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
  try{
    for(const width of [320,390,768,1280]){
      const page=await browser.newPage({viewport:{width,height:800}});
      let loads=0;const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.route("https://vision.test/**",async route=>{
        const url=new URL(route.request().url());
        if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width"><style>canvas{max-width:100%;height:auto}</style><canvas id="result"></canvas><button id="create">Crear</button><button id="variant">Variacion</button><script type="module">import {loadVisionMini} from "/vision-mini.mjs";let engine;const draw=async seed=>{engine=await loadVisionMini();engine.render(document.querySelector("canvas"),{category:"planeta",seed,palette:"ember",size:512});document.body.dataset.ready=String(seed)};document.querySelector("#create").onclick=()=>draw(10);document.querySelector("#variant").onclick=()=>draw(11);document.body.dataset.loaded="true";</script>'});
        if(url.pathname==="/vision-mini.mjs")return route.fulfill({contentType:"text/javascript",body:readFileSync(path.resolve(__dirname,"../browser/vision-mini.mjs"))});
        if(url.pathname==="/vision/model.json"){loads++;return route.fulfill({contentType:"application/json",body:readFileSync(path.resolve(__dirname,"../models/vision-mini/model.json"))});}
        return route.abort();
      });
      await page.goto("https://vision.test/");
      await page.locator('body[data-loaded="true"]').waitFor();
      assert.equal(loads,0,"Weights must not load before explicit create");
      await page.getByRole("button",{name:"Crear"}).click();
      await page.locator('body[data-ready="10"]').waitFor();
      assert.equal(loads,1);
      const canvas=page.locator("canvas");
      const first=await canvas.evaluate(el=>el.toDataURL());
      assert(first.startsWith("data:image/png;base64,"));
      assert.deepEqual(await canvas.evaluate(el=>[el.width,el.height]),[512,512]);
      await page.getByRole("button",{name:"Variacion"}).click();
      await page.locator('body[data-ready="11"]').waitFor();
      const second=await canvas.evaluate(el=>el.toDataURL());
      assert.notEqual(first,second);assert.equal(loads,1,"Cached weights should not reload");
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();console.log(width+"px Vision Mini browser generation passed.");
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
