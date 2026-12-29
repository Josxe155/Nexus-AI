// Browser fixtures: no external OAuth login or deletion.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{let options={headless:true};try{const sp=(await import("@sparticuz/chromium")).default;options={...options,executablePath:await sp.executablePath(),args:sp.args};}catch{}const b=await chromium.launch(options);
const fakeCloud=`let current=null;const auth={onAuthStateChanged(a,fn){fn(current)},updateProfile:async(u,d)=>Object.assign(u,d)};const a={get currentUser(){return current}};export async function connect(){return {a,auth}};export async function login(method){current={uid:"test-"+method,displayName:"Cuenta de prueba",email:"test@example.invalid",emailVerified:true,providerData:[{providerId:method+".com"}]};return current};export async function logout(){current=null};export async function emailLogin(){return login("email")};export async function linkProvider(){};export async function resetPassword(){};export async function resendVerification(){};export async function saveHistory(){};export async function loadHistory(){return null};export async function eraseHistory(){};export async function activeConnections(){return [Date.now()]};export async function deleteIdentityAccount(){current=null}`;
for(const [w,h] of [[320,640],[390,844],[768,1024],[1280,900],[1440,900]]){
 const c=await b.newContext({viewport:{width:w,height:h},serviceWorkers:"block"});const p=await c.newPage();const errors=[];p.on("pageerror",e=>errors.push(e.message));p.on("dialog",d=>d.accept());
 await c.route("**/*",route=>{const u=new URL(route.request().url());if(u.hostname!=="nexus-test.web.app")return route.abort();const n=u.pathname.slice(1)||"index.html";if(n==="cloud.mjs")return route.fulfill({contentType:"text/javascript",body:fakeCloud});const f=path.resolve("dist-firebase",n);if(!f.startsWith(path.resolve("dist-firebase")+path.sep)||!fs.existsSync(f))return route.fulfill({status:404,body:"missing"});const type=n.endsWith(".mjs")||n.endsWith(".js")?"text/javascript":n.endsWith(".html")?"text/html":n.endsWith(".css")?"text/css":n.endsWith(".json")?"application/json":n.endsWith(".svg")?"image/svg+xml":"application/octet-stream";return route.fulfill({contentType:type,body:fs.readFileSync(f)});});
 await p.goto("https://nexus-test.web.app"); await p.getByRole("button",{name:"Continuar como invitado"}).waitFor();
 async function fit(label){const s=await p.evaluate(()=>{const d=document.querySelector("#nexus-screen").getBoundingClientRect(),a=document.querySelector(".screen-body");return{left:d.left,right:d.right,top:d.top,bottom:d.bottom,w:innerWidth,h:innerHeight,overflow:a.scrollWidth>a.clientWidth+1}});assert(s.left>=-1&&s.right<=w+1&&s.top>=-1&&s.bottom<=h+1&&!s.overflow,label+" "+JSON.stringify(s));}
 await fit("welcome");await p.getByRole("button",{name:"Inicia sesión de otra forma"}).click();await p.getByRole("button",{name:"Continuar con Facebook"}).waitFor();await fit("login");
 await p.getByRole("button",{name:"Volver",exact:true}).click();await p.getByRole("button",{name:"Continuar como invitado"}).click();await p.waitForFunction(()=>document.querySelector("#status").textContent==="Listo");
 await p.locator("#prompt").fill("12+8");await p.locator("#send").click();await p.getByText("12 + 8 = 20.",{exact:true}).waitFor();
 if(w<875)await p.getByRole("button",{name:"Más",exact:true}).last().click();else await p.getByRole("button",{name:"Configuración",exact:true}).click();
 await p.getByRole("heading",{name:"Configuración",exact:true}).waitFor();await fit("settings");
 for(const sec of ["Personalizar Nexus AI","General","Uso y límites","Notificaciones","Voz","Seguridad","Seguridad e inicio de sesión","Código y herramientas","Almacenamiento","Centro de privacidad","Historial y datos"]){
  await p.locator(".settings-menu .screen-row").filter({hasText:sec}).first().click();
  await fit(sec);await p.getByRole("button",{name:"Volver",exact:true}).click();
 }
 const search=p.getByRole("searchbox",{name:"Buscar en Configuración"});await search.fill("privacidad");assert.equal(await p.locator(".settings-menu .screen-row:visible").count(),1);await search.fill("");
 await p.locator(".settings-menu .screen-row").filter({hasText:"Historial y datos"}).first().click();
 await p.getByRole("button",{name:/Archivar el historial del chat/}).click();
 await p.getByRole("button",{name:/Ver chats archivados/}).click();
 await p.getByRole("button",{name:/12\+8/}).click();
 await p.getByRole("button",{name:"Volver",exact:true}).click();await p.getByRole("button",{name:"Volver",exact:true}).click();
 await p.locator(".settings-menu .screen-row").filter({hasText:"General"}).first().click();await p.getByLabel("Apariencia").selectOption("light");assert.equal(await p.locator("html").getAttribute("data-theme"),"light");await p.getByLabel("Apariencia").selectOption("dark");await p.getByRole("button",{name:"Volver",exact:true}).click();
 
 await p.getByRole("button",{name:"Volver",exact:true}).click();
 if(w<875)await p.getByRole("button",{name:"Abrir menú"}).click();
 await p.getByRole("button",{name:"12+8",exact:true}).click();
 if(w<875)await p.getByRole("button",{name:"Más",exact:true}).last().click();else await p.getByRole("button",{name:"Configuración",exact:true}).click();
 await p.getByRole("button",{name:"Cambiar de cuenta Elegir otro inicio de sesión"}).click();await p.getByRole("button",{name:"Continuar con Google"}).click();await p.getByText("Cuéntanos sobre ti.",{exact:true}).waitFor();await fit("profile");
 await p.getByRole("button",{name:"Empezar a chatear"}).click();await p.getByRole("button",{name:"No permitir"}).click();await p.getByText("¿En qué puedo ayudarte?",{exact:true}).waitFor();assert.equal(await p.getByText("12 + 8 = 20.",{exact:true}).count(),0);
 if(w<875){await p.getByRole("button",{name:"Abrir menú"}).click();await p.getByRole("button",{name:"Mi cuenta"}).click();}else await p.getByRole("button",{name:"Mi cuenta"}).click();
 await p.getByText("Cuenta de prueba",{exact:true}).waitFor();await fit("account");await p.getByRole("button",{name:"Cerrar sesión",exact:true}).click();await p.getByRole("button",{name:"Continuar como invitado"}).click();await p.getByText("12 + 8 = 20.",{exact:true}).waitFor();
 assert.equal(errors.length,0,errors.join(";"));console.log(w+"x"+h+" acceso, onboarding, ajustes, búsqueda, perfil y aislamiento aprobados");await c.close();
}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
