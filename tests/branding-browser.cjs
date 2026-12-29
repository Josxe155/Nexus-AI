/* Independent UI skin/icon fixture: verifies no data service, no model inference. */
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{
 let options={headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]};if(process.env.CHROMIUM_PATH)options.executablePath=process.env.CHROMIUM_PATH;else if(fs.existsSync("/tmp/chromium"))options.executablePath="/tmp/chromium";else try{const sp=(await import("@sparticuz/chromium")).default;options={...options,executablePath:await sp.executablePath(),args:sp.args};}catch{}
 const b=await chromium.launch(options);
 const root=path.resolve(__dirname,"../browser");
 let html=fs.readFileSync(path.join(root,"index.html"),"utf8").replace(/<script[^>]*>[^]*?<\/script>/g,"");
 if(!html.includes("refresh.css"))html=html.replace("</head>",'<link rel="stylesheet" href="./refresh.css"></head>');
 html=html.replace("</body>",`<script type="module">
 import {refreshStaticIcons,decorateMessageActions,decorateMoreIcons} from "./icons.mjs";
 refreshStaticIcons();decorateMessageActions();
 const shell=document.createElement("dialog");shell.id="nexus-screen";shell.className="nexus-screen";shell.dataset.page="more";shell.innerHTML='<div class="screen-shell"><header class="screen-bar"><button class="screen-circle" aria-label="Volver">‹</button><h2>Más</h2><button class="screen-circle" aria-label="Configuración">⚙</button></header><section class="screen-body"><div class="more-grid"><button class="more-tile" data-id="code">Nexus Codex<svg viewBox="0 0 24 24"><path d="M0 0L3 4"/></svg></button><button class="more-tile" data-id="images">Imágenes</button></div></section><nav class="more-bottom-nav"><button aria-label="Inicio"></button><button aria-label="Más" class="active"></button></nav></div>';document.body.append(shell);decorateMoreIcons();
 document.querySelectorAll('#side-more,#nav-more').forEach(bt=>bt.onclick=()=>shell.showModal());shell.querySelector('.screen-circle').onclick=()=>shell.close();
 document.getElementById("open-menu").onclick=()=>{document.getElementById("sidebar").classList.add("open")};
 document.getElementById("close-menu").onclick=()=>{document.getElementById("sidebar").classList.remove("open")};
 window.fixtureMessage=()=>{document.getElementById('welcome').hidden=true;const msg=document.createElement('article');msg.className="message assistant is-streaming";msg.innerHTML='<img src="./nexus-logo.svg" alt="Nexus AI"><div class="content"><div class="bubble">Hola, soy Nexus.</div><div class="actions"><button class="message-action" type="button" aria-label="Copiar">⧉</button><button class="message-action" type="button" aria-label="Me gusta">♡</button></div></div>';document.getElementById('messages').replaceChildren(msg)};
 const strong=document.getElementById("model-label")||document.querySelector(".brand strong");strong.id="model-label";strong.textContent="Nexus Mini · Creativo";
 document.documentElement.dataset.fixtureReady="yes";
 </script></body>`);
 for(const [w,h] of [[320,568],[390,844],[768,1024],[1280,900],[1440,900]]){
  const c=await b.newContext({viewport:{width:w,height:h}}),p=await c.newPage();const errors=[];p.on("pageerror",e=>errors.push(e.message));
  await c.route("**/*",route=>{const u=new URL(route.request().url()),n=u.pathname.slice(1)||"index.html";if(u.hostname!=="nexus.test")return route.abort();if(n==="index.html")return route.fulfill({contentType:"text/html",body:html});const f=path.resolve(root,n);if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return route.fulfill({status:404,body:"missing"});return route.fulfill({contentType:n.endsWith(".svg")?"image/svg+xml":n.endsWith(".mjs")?"text/javascript":"text/css",body:fs.readFileSync(f)});});
  await p.goto("https://nexus.test");await p.waitForFunction(()=>document.documentElement.dataset.fixtureReady==="yes");
  assert.equal(await p.locator("body").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(0, 0, 0)");
  assert.equal(await p.locator("#model-info").isVisible(),true);
  assert.equal(await p.locator("#open-menu .nx-icon").count(),1);
  await p.evaluate(()=>fixtureMessage());await p.waitForSelector('.message-action svg[data-nexus-icon="copy"]');
  await p.locator('.message-action[aria-label="Copiar"]').evaluate(e=>e.textContent="✓");await p.waitForSelector('.message-action svg[data-nexus-icon="check"]');
  await p.locator('.message-action[aria-label="Copiar"]').evaluate(e=>e.textContent="⧉");await p.waitForSelector('.message-action svg[data-nexus-icon="copy"]');
  const fit=await p.evaluate(()=>{const header=document.querySelector(".top");return {viewport:innerWidth,document:document.documentElement.scrollWidth,header:header.scrollWidth,width:header.clientWidth,brand:document.querySelector("#model-info").getBoundingClientRect().right}});
  assert(fit.document<=w+1&&fit.header<=fit.width+1&&fit.brand<=w,JSON.stringify(fit));
  await p.locator(w<881?"#nav-more":"#side-more").click();await p.waitForSelector(".more-tile svg[data-nexus-icon='code']");
  const dialog=await p.locator("#nexus-screen").boundingBox();assert(dialog.x>=-1&&dialog.x+dialog.width<=w+1&&dialog.y>=-1&&dialog.y+dialog.height<=h+1,JSON.stringify(dialog));
  await p.getByRole("button",{name:"Volver"}).click();
  await p.emulateMedia({reducedMotion:"reduce"});assert.equal(await p.locator(".bubble").evaluate(e=>getComputedStyle(e,"::after").animationName),"none");
  await p.emulateMedia({reducedMotion:"no-preference"});await p.evaluate(()=>document.documentElement.dataset.motion="no");assert.equal(await p.locator(".bubble").evaluate(e=>getComputedStyle(e,"::after").animationName),"none");
  await p.evaluate(()=>document.documentElement.dataset.theme="light");assert.equal(await p.locator("body").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(255, 255, 255)");
  await p.evaluate(()=>document.documentElement.dataset.theme="dark");
  if(process.env.NEXUS_SCREENSHOTS && (w===390||w===1280))await p.screenshot({path:path.join(process.env.NEXUS_SCREENSHOTS,"nexus-"+w+".png")});
  assert.deepEqual(errors,[]);console.log(w+"x"+h+": logo/controls/model label/motion OK");await c.close();
 }
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
