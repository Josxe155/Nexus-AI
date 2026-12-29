// Isolated browser fixtures: no actual provider account access or network.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
 try{
 for(const w of [320,390,768,1280]){
  const page=await browser.newPage({viewport:{width:w,height:800},serviceWorkers:"block"});
  const requests=[];const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>{
   const u=new URL(r.request().url());
   if(u.hostname==="nexus-test.invalid"){
    if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:'<style>body{margin:0;background:black;color:white;font:16px system-ui}*{box-sizing:border-box}</style><link rel="stylesheet" href="/integration-tools.css"><main id="app"></main><script type="module">import{createIntegrationTools,createDeveloperPanel}from"./integration-tools.mjs";window.showAPI=()=>document.querySelector("#app").replaceChildren(createDeveloperPanel());document.querySelector("#app").append(createIntegrationTools());</script>'});
    if(["/integration-tools.mjs","/integration-tools.css"].includes(u.pathname))return r.fulfill({contentType:u.pathname.endsWith("mjs")?"text/javascript":"text/css",body:fs.readFileSync(path.join("browser",u.pathname.slice(1)))});
   }
   if(u.hostname==="api.github.com"){
    requests.push(r.request());return r.fulfill({contentType:"application/json",headers:{"Access-Control-Allow-Origin":"*"},body:JSON.stringify({full_name:"Josxe155/Nexus-AI",description:"<script>alert(1)</script>",private:false,stargazers_count:3,forks_count:2,language:"JavaScript"})});
   }
   return r.abort();
  });
  await page.goto("https://nexus-test.invalid/");
  const lookup=page.getByRole("button",{name:"Consultar",exact:true});
  await lookup.waitFor();assert.equal(requests.length,0);
  await page.getByLabel("Repositorio público de GitHub").fill("https://github.com/user/repo");await lookup.click();
  await page.getByText("Escribe propietario/repositorio, sin enlaces.").waitFor();assert.equal(requests.length,0);
  await page.getByLabel("Repositorio público de GitHub").fill("Josxe155/Nexus-AI");await lookup.click();
  await page.getByText("<script>alert(1)</script>",{exact:true}).waitFor();
  assert.equal(requests.length,1);assert.equal(requests[0].url(),"https://api.github.com/repos/Josxe155/Nexus-AI");assert.equal(requests[0].headers().authorization,undefined);
  assert.equal(await page.getByRole("link",{name:"Abrir repositorio"}).getAttribute("href"),"https://github.com/Josxe155/Nexus-AI");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,"Integrations fit "+w);
  await page.evaluate(()=>window.showAPI());
  await page.getByText("API local · CPU").waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,"Developer panel fits "+w);
  assert.equal(requests.length,1);assert.equal(errors.length,0,errors.join(";"));
  await page.close();
  console.log(w+"px: integration, explicit fetch, escaped metadata, API local instructions passed");
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
