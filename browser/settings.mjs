import {createEnginePanel,createAdvancedModelPanel,createAnalysisPanel} from "./local-model-panel.mjs?v=21";
import {localModelStatus,refreshModelEngine,engineConnected,disconnectModelEngine} from "./local-model-client.mjs?v=21";
import {historySync} from "./history-sync.mjs?v=19";
import {createVisionStudio} from "./vision-studio.mjs?v=19";
import {createModelSelector,DEFAULT_MODEL_ID,resolveModel,modelDisplayName} from "./model-catalog.mjs?v=21";
import {createCanvas,createCodeStudio,safeHtmlPreview} from "./studio.mjs?v=19";
import {createCommunication} from "./communication.mjs?v=19";
import {createSummary,createImageStudio} from "./creative.mjs?v=19";
import {createIntegrationTools,createDeveloperPanel} from "./integration-tools.mjs?v=19";
// Nexus AI account and preferences: device-local settings, real OAuth through
// Firebase, no enumeration of the device's accounts and no extra scopes.
const key="nexus-ai-prefs-v1";
const defaults={modelId:DEFAULT_MODEL_ID,name:"",age:"",context:true,suggestions:true,motion:true,textSize:"normal",voiceRate:1,notifications:false,notifyResponses:true,theme:"dark",startScreen:"last",haptic:false,safeMode:false,voiceLang:"es-ES",voiceURI:"",dictationHistory:false,dictationLog:[],dictionary:[],referenceImages:[],trustedName:"",trustedPhone:"",notes:[],projects:[],scheduled:[],codeDraft:"",canvasDraft:{title:"Sin título",text:""},siteDraft:"",pinnedTiles:[]};
let scope="guest",prefs={...defaults},user=null;
export function preferences(){return prefs;}
export function selectedModel(){return resolveModel(prefs.modelId);}
export function setScope(uid){scope=uid||"guest";try{prefs={...defaults,...JSON.parse(localStorage.getItem(key+":"+scope)||"{}")};}catch{prefs={...defaults};}apply();}
function apply(){document.documentElement.dataset.theme=prefs.theme==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):prefs.theme;document.documentElement.dataset.textSize=prefs.textSize;document.documentElement.dataset.motion=prefs.motion?"yes":"no";const h=document.querySelector("#welcome h1"),s=document.querySelector(".examples");if(h)h.textContent=prefs.name?"¡Hola, "+prefs.name.split(/\s+/)[0]+"!":"¿Qué quieres hacer hoy?";if(s)s.hidden=!prefs.suggestions;const model=document.querySelector("#model-label");if(model)model.textContent=modelDisplayName(prefs.modelId);}
function save(k,v){prefs[k]=v;try{localStorage.setItem(key+":"+scope,JSON.stringify(prefs));}catch{}apply();}
export async function notifyComplete(){
 if(!prefs.notifications||!prefs.notifyResponses||!document.hidden||typeof Notification==="undefined"||Notification.permission!=="granted")return;
 try{const r=await navigator.serviceWorker?.ready;if(r)await r.showNotification("Nexus AI",{body:"Tu respuesta está lista.",icon:"./nexus-logo.svg?v=19",tag:"nexus-response"});else new Notification("Nexus AI",{body:"Tu respuesta está lista."});}catch{}
}
export function applyDictionary(text){let out=String(text||"");for(const pair of prefs.dictionary||[]){if(pair.from&&pair.to)out=out.split(pair.from).join(pair.to);}return out;}
export function recordDictation(text){if(prefs.dictationHistory&&text)save("dictationLog",[{text:String(text).slice(0,400),at:Date.now()},...(prefs.dictationLog||[])].slice(0,30));}
export function reduceSensitive(text){return /\b(?:pornograf[ií]a|sexo expl[ií]cito|gore|contenido sexual expl[ií]cito|suicidio paso a paso|autolesi[oó]n detallada)\b/i.test(String(text||""));}
if(typeof matchMedia==="function")matchMedia("(prefers-color-scheme: light)").addEventListener?.("change",()=>{if(prefs.theme==="system")apply();});
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const glyphs={folder:"M3 6h6l3 3h9v11H3z",image:"M3 4h18v16H3z M7 9h.01 M4 18l5-5 4 4 3-3 5 4",clock:"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 6v6l-3 3",plug:"M8 3v6m8-6v6M6 9h12v3a6 6 0 0 1-6 6v3",slider:"M3 7h18M3 17h18M9 4v6m6 4v6",menu:"M5 8h14M5 15h10",home:"M3 11 12 3l9 8v9h-6v-6H9v6H3z",grid:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",account:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2a8 8 0 0 1 16 0v2',switch:'M20 7v5h-5M4 17v-5h5M5 9a8 8 0 0 1 14-3l1 1M19 15a8 8 0 0 1-14 3l-1-1',spark:'M12 2l2.5 6.5L21 11l-6.5 2.5L12 20l-2.5-6.5L3 11l6.5-2.5Z',gear:'M12 3l3 2 4 1 1 4-2 3 1 4-4 2-3-2-4 2-3-2 1-4-2-3 1-4 4-1Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',chart:'M4 4h16v16H4z M6 15l4-5 3 3 4-5',bell:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4z M10 20a2 2 0 0 0 4 0',voice:'M4 10v4M8 5v14M12 2v20M16 6v12M20 9v6',shield:'M12 3 21 7v5c0 5-5 8-9 10-4-2-9-5-9-10V7z M8 12l3 3 5-6',lock:'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4M12 15v2',code:'M9 7l-5 5 5 5m6-10 5 5-5 5',disk:'M5 5h14l3 10v5H2v-5z M2 15h20M7 17h3',history:'M3 5h18v4H3z M5 9v12h14V9 M10 13h4',mail:'M3 5h18v14H3z M3 6l9 7 9-7',phone:'M5 4l4 1 1 5-2 2c1 3 3 5 6 6l2-2 5 1v4c-7 3-19-9-16-17z',exit:'M10 4H5v16h5M9 12h12m-4-4 4 4-4 4',back:'M19 12H5l6-6m-6 6 6 6',info:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 10v6m0-9h.01',search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6'};
function ico(name){const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",glyphs[name]||glyphs.info);svg.append(path);return svg;}
function btn(text,fn,cls="screen-button"){const b=make("button",cls,text);b.type="button";b.onclick=()=>fn();return b;}
function field(label,type="text",value=""){const el=make("input","screen-input");el.type=type;el.placeholder=label;el.setAttribute("aria-label",label);el.value=value;return el;}
function card(...items){const c=make("div","screen-card");c.append(...items);return c;}
function row(icon,label,detail,fn){const r=make(fn?"button":"div","screen-row");if(fn){r.type="button";r.onclick=()=>fn();}r.append(ico(icon));const t=make("div","row-label");t.append(make("span","",label));if(detail)t.append(make("small","",detail));r.append(t);if(fn){const arrow=make("span","screen-chevron","›");arrow.setAttribute("aria-hidden","true");r.append(arrow);}return r;}
function toggle(icon,label,detail,k){const r=row(icon,label,detail);const checkbox=make("input","screen-switch");checkbox.type="checkbox";checkbox.checked=!!prefs[k];checkbox.setAttribute("aria-label",label);checkbox.onchange=()=>save(k,checkbox.checked);r.append(checkbox);return r;}
function txt(value){return make("p","screen-copy",value);}
function blobDownload(value){const a=make("a");const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));a.href=u;a.download="Nexus-AI-historial.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
export function setupSettings(ctx){
 const syncButton=document.getElementById("sync-state");
 const sync=historySync({
  read:ctx.getHistory,restore:data=>ctx.restoreHistory(data,true),locked:()=>!ctx.canRestore(),
  notify:message=>{
   syncButton.hidden=!user;
   syncButton.textContent=message||"Sincronizar chats";
   const current=document.getElementById("sync-detail");
   if(current)current.textContent=message||"Sincronización desactivada";
   const label=document.querySelector("#sync-control .row-label span");
   if(label)label.textContent=sync.enabled()?"Desactivar sincronización":"Activar sincronización";
  }
 });
 syncButton.onclick=()=>history();
 window.addEventListener("storage",e=>{
  if(sync.enabled()&&e.key===sync.key()&&!e.newValue)sync.disable();
 });
 const shell=make("dialog","nexus-screen");shell.id="nexus-screen";document.body.append(shell);
 const root=make("div","screen-shell");shell.append(root);
 let page="",cloud=null,session=null,authBusy=false,authObserver=null,communication=null,advancedModelPanel=null,enginePanel=null;
 const disposeCommunication=()=>{communication?.dispose();communication=null;advancedModelPanel?.dispose();advancedModelPanel=null;enginePanel?.dispose();enginePanel=null;};
 const settingsPages=new Set(["settings","account","personalize","general","usage","notifications","voice","safety","security","tools","storage","privacy","history","memory","behavior","dictionary","dictlog","archive","providers","sessions","trusted","about","refs","browse","location","delete","developer"]);
 const show=(name,title,body,back=()=>settings())=>{
  disposeCommunication();page=name;shell.dataset.page=name;shell.dataset.settings=String(settingsPages.has(name));root.replaceChildren();const bar=make("header","screen-bar");
  const b=btn("",back,"screen-circle");b.setAttribute("aria-label","Volver");b.append(ico(name==="more"?"menu":"back"));
  bar.append(b,make("h2","",title));const info=btn("",()=>name==="more"?settings():informationMenu(),"screen-circle"+(["settings","more"].includes(name)?"":" hidden-circle"));info.setAttribute("aria-label",name==="more"?"Configuración":"Información");info.append(ico(name==="more"?"gear":"info"));bar.append(info);root.append(bar);
  const inner=make("section","screen-body");inner.append(body);root.append(inner);if(settingsPages.has(name))root.append(desktopNav(name));
  if(!shell.open)shell.showModal();inner.scrollTop=0;return inner;
 };
 const close=()=>{disposeCommunication();if(shell.open)shell.close();};
 shell.addEventListener("close",disposeCommunication);window.addEventListener("pagehide",disposeCommunication);
 shell.addEventListener("cancel",e=>{e.preventDefault();if(page==="settings"||page==="welcome"||page==="more")close();else settings();});
 function applyIdentity(u){
  const previous=user;if((previous?.uid||null)!==(u?.uid||null)){disposeCommunication();disconnectModelEngine();if(["next","code","canvas","summary","image-create","vision","images","plugins","developer","models","advanced-image","advanced-voice","advanced-analysis"].includes(page)&&shell.open){close();root.replaceChildren();}}user=u||null;ctx.changeScope(user?.uid||null);
  sync.change(user?.uid||null);
  if(user&&session)void sync.start(session,cloud.validateHistory).catch(()=>sync.disable("Almacenamiento no disponible"));
  if(user)ctx.visit();
  if(previous&&!user&&!authBusy&&shell.open&&page!=="welcome")welcome();
  if(!previous&&user&&!authBusy&&shell.open&&page==="welcome")close();
 }
 async function getCloud(){
  if(!ctx.hosted)throw Error("Las cuentas están disponibles en la página de Firebase.");
  if(!cloud)cloud=await import("./cloud.mjs?v=19");
  session=await cloud.connect();
  applyIdentity(session.a.currentUser);
  if(!authObserver)authObserver=session.auth.onAuthStateChanged(session.a,u=>applyIdentity(u))||true;
  return cloud;
 }
 const status=(p,msg)=>p.textContent=msg;
 const section=(title,...els)=>{const body=make("div","settings-section");body.append(make("h3","settings-section-title",title),...els);return body;};
 const choice=(label,items,k)=>{const r=row("gear",label);const select=make("select","screen-select");select.setAttribute("aria-label",label);for(const [v,t] of items){const o=make("option","",t);o.value=v;select.append(o);}select.value=prefs[k];select.onchange=()=>save(k,select.value);r.append(select);return r;};
 const infoPage=(title,text,back)=>show("info",title,txt(text),back);
 const unavailable=(title,detail,back)=>row("info",title,"No disponible · "+detail,()=>infoPage(title,detail,back));
 const bytes=n=>n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(1)+" MB";
 const dataBytes=v=>new TextEncoder().encode(JSON.stringify(v)).byteLength;
 const indicator=(title,value,max,note)=>{const e=make("div","usage-meter");e.append(make("div","meter-title",title+" · "+value+" / "+max));const bar=make("progress");bar.max=max;bar.value=value;bar.setAttribute("aria-label",title);e.append(bar,txt(note||""));return e;};
 
 const doAction=(button,p,fn)=>async()=>{if(authBusy)return;authBusy=true;button.disabled=true;try{await fn();}catch(e){status(p,e.code==="auth/account-exists-with-different-credential"?"Este correo ya tiene una cuenta. Accede con el método original y vincula el nuevo desde Seguridad.":e.message||"No fue posible completar la operación.");}finally{button.disabled=false;authBusy=false;}};
 function desktopNav(active){
  const n=make("nav","desktop-settings-nav");n.setAttribute("aria-label","Secciones de configuración");
  const groups=[["Cuenta",[["account","Cuenta",account],["security","Seguridad e inicio de sesión",security],["safety","Seguridad",safety],["usage","Uso y límites",usage]]],["Aplicación",[["general","General",general],["personalize","Personalizar",personalize],["notifications","Notificaciones",notifications],["voice","Voz",voice]]],["Datos y privacidad",[["history","Historial y datos",history],["archive","Chats archivados",archived],["storage","Almacenamiento",storage],["privacy","Centro de privacidad",privacy]]],["Integraciones",[["plugins","Complementos",plugins],["tools","Nexus Codex",codePanel],["developer","API y desarrolladores",developer]]]];
  for(const [title,items] of groups){n.append(make("h3","",title));for(const [id,l,fn] of items){const b=btn("",()=>fn(),"desktop-setting"+(active===id?" current":""));b.append(ico(id==="general"?"gear":id==="voice"?"voice":id==="security"?"lock":id==="notifications"?"bell":id==="tools"?"code":"info"),make("span","",l));n.append(b);}}
  return n;
 }
 function informationMenu(){
  const existing=root.querySelector(".info-popover");if(existing){existing.remove();return;}
  const n=make("div","info-popover");n.setAttribute("role","menu");
  for(const [label,fn] of [["Informar de un problema con la aplicación",reportIssue],["Centro de ayuda",help],["Términos de uso",()=>legal("usage")],["Política de privacidad",privacy],["Licencias",licenses],["Nexus AI · versión 0.1",about]]){const b=btn(label,()=>{n.remove();fn();},"");b.setAttribute("role","menuitem");n.append(b);}root.append(n);
 }
 function reportIssue(){const body=make("div","screen-stack"),p=txt("Describe el problema. Puedes descargar el informe para compartirlo tú mismo; no se envía automáticamente."),input=make("textarea","code-editor");input.placeholder="¿Qué ocurrió?";input.setAttribute("aria-label","Descripción del problema");input.maxLength=4000;body.append(p,input,btn("Descargar informe",()=>blobDownload({app:"Nexus AI",description:input.value,version:"0.1",date:new Date().toISOString()}),"screen-primary"));show("report","Informar de un problema",body,settings);}
 function help(){const body=make("div","screen-stack");body.append(card(row("info","Primeros pasos","Crea un chat y escribe una pregunta.",()=>{close();ctx.newChat();}),row("voice","Nexus Live","Voz local",next),row("lock","Acceso y cuenta","Métodos disponibles",account),row("history","Exportar conversaciones","Historial y datos",history)),txt("El modelo se ejecuta en el navegador y todavía es experimental. Las funciones requieren compatibilidad del dispositivo."));show("help","Centro de ayuda",body,settings);}
 function licenses(){const body=make("div","screen-stack");body.append(txt("Nexus AI contiene modelos propios y perfiles preentrenados externos. Los modelos y motores conservan sus licencias originales. Consulta el repositorio para las fuentes, pesos y condiciones de uso."),btn("Ver repositorio",()=>window.open("https://github.com/Josxe155/Nexus-AI","_blank","noopener,noreferrer")));show("licenses","Licencias",body,settings);}
 function more(){
  ctx.closeMenu();const body=make("div","screen-stack"),grid=make("div","more-grid"),q=field("Buscar","search");
  const tiles=[["space","Espacio","history",space],["projects","Proyectos","folder",projects],["images","Imágenes","image",images],["scheduled","Se programó","clock",scheduled],["code","Nexus Codex","code",codePanel],["plugins","Complementos","plug",plugins],["personalize","Personalizar","slider",personalize],["sites","Sites","grid",sitePanel],["canvas","Canvas","history",()=>canvas()],["summary","Resúmenes","history",()=>summary()],["developer","API y desarrolladores","lock",developer],["models","Modelos","spark",models]];
  const ordered=[...tiles].sort((a,b)=>Number(prefs.pinnedTiles.includes(b[0]))-Number(prefs.pinnedTiles.includes(a[0])));
  for(const [id,label,glyph,fn] of ordered){let skip=false,timer=null,button=btn("",()=>{if(!skip)fn();skip=false;},"more-tile");button.dataset.id=id;button.append(make("span","",label),ico(glyph));if(prefs.pinnedTiles.includes(id))button.setAttribute("aria-label",label+" · fijado");const pin=()=>{skip=true;save("pinnedTiles",prefs.pinnedTiles.includes(id)?prefs.pinnedTiles.filter(x=>x!==id):[...prefs.pinnedTiles,id]);more();};button.addEventListener("pointerdown",()=>{skip=false;timer=setTimeout(pin,650);});for(const event of ["pointerup","pointercancel","pointerleave"])button.addEventListener(event,()=>clearTimeout(timer));button.addEventListener("contextmenu",e=>{e.preventDefault();clearTimeout(timer);pin();});grid.append(button);}
  q.oninput=()=>{for(const b of grid.children)b.hidden=!b.textContent.toLowerCase().includes(q.value.trim().toLowerCase());};const search=make("div","settings-search more-search");search.append(ico("search"),q);body.append(grid);show("more","Mantén presionado para fijar",body,close);root.append(search);const nav=make("nav","more-bottom-nav");for(const [label,glyph,fn] of [["Inicio","home",()=>{close();ctx.newChat();}],["Nexus Live","voice",next],["Más","grid",more]]){const b=btn("",fn,label==="Más"?"active":"");b.setAttribute("aria-label",label);b.append(ico(glyph));nav.append(b);}root.append(nav);
 }
 function space(){const body=make("div","screen-stack"),q=field("Título de la nota"),input=make("textarea","code-editor");input.setAttribute("aria-label","Contenido de la nota");input.placeholder="Escribe una nota…";input.maxLength=10000;body.append(q,input,btn("Guardar nota",()=>{if(!q.value.trim()||!input.value.trim())return;save("notes",[{id:crypto.randomUUID(),title:q.value.trim().slice(0,100),text:input.value},...prefs.notes].slice(0,30));space();},"screen-primary"));for(const n of prefs.notes)body.append(card(row("history",n.title,n.text.slice(0,80),()=>{show("note",n.title,txt(n.text),space);}),row("exit","Eliminar nota","",()=>{if(confirm("¿Eliminar esta nota?")){save("notes",prefs.notes.filter(x=>x.id!==n.id));space();}})));show("space","Espacio",body,more);}
 function projects(){const body=make("div","screen-stack"),input=field("Nombre del proyecto");body.append(input,btn("Crear proyecto",()=>{if(!input.value.trim()||prefs.projects.length>=20)return;save("projects",[{id:crypto.randomUUID(),title:input.value.trim().slice(0,80),chats:[]},...prefs.projects]);projects();},"screen-primary"));for(const p of prefs.projects)body.append(card(row("disk",p.title,p.chats.length+" conversaciones",()=>project(p.id))));show("projects","Proyectos",body,more);}
 function project(id){const p=prefs.projects.find(x=>x.id===id);if(!p){projects();return;}const body=make("div","screen-stack"),all=ctx.getHistory().chats.filter(x=>!x.archived);for(const c of all){const on=p.chats.includes(c.id);body.append(card(row("history",c.title,on?"Incluida · abrir":"Agregar al proyecto",()=>{if(on){close();ctx.openChat(c.id);}else{save("projects",prefs.projects.map(x=>x.id===id?{...x,chats:[...x.chats,c.id]}:x));project(id);}})));}body.append(btn("Eliminar proyecto",()=>{if(confirm("¿Eliminar solo el proyecto, conservando sus chats?")){save("projects",prefs.projects.filter(x=>x.id!==id));projects();}}));show("project",p.title,body,projects);}
 function images(){const body=make("div","screen-stack"),grid=make("div","reference-grid");for(const [i,url] of prefs.referenceImages.entries()){const im=make("img");im.src=url;im.alt="Imagen "+(i+1);const c=make("div","reference-item");c.append(im);grid.append(c);}body.append(btn("Crear imagen",imageStudio,"screen-primary"),btn("Nexus Vision Mini",visionStudio),btn("Nexus Vision Pro",()=>advancedModel("image",images)),grid,btn("Agregar imágenes",referencePhotos),txt("Galería local, editor gráfico y modelo visual experimental propio."));show("images","Imágenes",body,more);}
 function scheduled(){const body=make("div","screen-stack"),label=field("Recordatorio"),dt=field("Fecha y hora","datetime-local");body.append(txt("Avisos locales mientras Nexus AI esté abierto. No se ejecutan tareas con la página cerrada."),label,dt,btn("Programar recordatorio",()=>{const at=new Date(dt.value).getTime();if(!label.value.trim()||!Number.isFinite(at)||at<=Date.now()||prefs.scheduled.length>=30)return;save("scheduled",[{id:crypto.randomUUID(),title:label.value.trim().slice(0,100),at,done:false},...prefs.scheduled]);scheduled();},"screen-primary"));for(const r of prefs.scheduled)body.append(card(row("bell",r.title,new Date(r.at).toLocaleString("es")+(r.done?" · completado":""),()=>{if(confirm("¿Eliminar este recordatorio?")){save("scheduled",prefs.scheduled.filter(x=>x.id!==r.id));scheduled();}})));show("scheduled","Se programó",body,more);}
 setInterval(()=>{const due=prefs.scheduled.filter(r=>!r.done&&r.at<=Date.now());if(!due.length)return;const delivered=[];for(const r of due){try{if(!document.hidden){ctx.reminder(r.title);delivered.push(r.id);}else if(prefs.notifications&&typeof Notification!=="undefined"&&Notification.permission==="granted"){new Notification("Nexus AI",{body:r.title});delivered.push(r.id);}}catch{}}if(delivered.length)save("scheduled",prefs.scheduled.map(r=>delivered.includes(r.id)?{...r,done:true}:r));},15000);
 function plugins(){const body=make("div","screen-stack");body.append(card(row("lock","Google","Inicio de sesión disponible",account),row("search","Búsqueda web","Abre Google",browserTools),row("account","Ubicación","Permiso a petición",locationPage),row("code","Calculadora y archivos","Herramientas locales",()=>{close();ctx.openTools();})),createIntegrationTools(),section("Por conectar",card(...["Gmail","Google Calendar","Google Drive","Contactos","Canva","GitHub"].map(l=>row("lock",l,"No conectado",()=>infoPage(l,"La conexión de datos necesita un permiso específico y una integración segura. No se solicita ni se almacena tu contraseña en Nexus AI.",plugins))))),txt("Las integraciones de datos no se activan automáticamente con el inicio de sesión."));show("plugins","Complementos",body,more);}
 function saveText(text,name,type="text/plain"){const a=make("a"),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function advancedModel(kind,back=models){
  const factory=kind==="analysis"?options=>createAnalysisPanel(options):options=>createAdvancedModelPanel(kind,options);
  const panel=factory({canUse:()=>!ctx.isBusy(),onUse:t=>{close();ctx.prepare(t.slice(0,4000));}});
  show("advanced-"+kind,kind==="analysis"?"Nexus Astrion · Visión":kind==="image"?"Nexus Vision Pro":"Nexus Live · Whisper",panel.element,back);advancedModelPanel=panel;
 }
 function models(){
  ctx.closeMenu();let body=make("div","screen-stack");const local=createEnginePanel({onRefresh:()=>{if(shell.open&&shell.dataset.page==="models")models();}});
  const choose=async(id,entry)=>{
   if(ctx.isBusy())return;
   if(entry.kind==="external"){
    if(!engineConnected()){local.status.textContent="Conecta el motor local con la clave de la terminal para utilizar "+entry.name+".";local.element.scrollIntoView({block:"start",behavior:"smooth"});return;}
    try{await refreshModelEngine(AbortSignal.timeout(10000));if(!localModelStatus(id)){local.status.textContent="El modelo "+entry.name+" aún no está instalado. Usa Instalar modelos en Nexus.";return;}}
    catch(e){local.status.textContent=e.message;return;}
   }
   if(!shell.open||shell.dataset.page!=="models"||ctx.isBusy())return;
   save("modelId",resolveModel(id).id);close();
  };
  body.append(createModelSelector({selected:prefs.modelId,onSelect:choose,onCodex:codePanel,onVision:visionStudio,onAdvancedImage:()=>advancedModel("image"),onAdvancedVoice:()=>advancedModel("voice"),onAdvancedAnalysis:()=>advancedModel("analysis"),isInstalled:localModelStatus}),local.element);
  show("models","Seleccionar modelo",body,close);enginePanel=local;
 }
 function codePanel(){const body=make("div","screen-stack");body.append(card(row("spark","Modelos de Nexus Codex","Galact 1.2 Pro · modelo preentrenado local",models)),createCodeStudio({initial:prefs.codeDraft||"",onChange:v=>save("codeDraft",v),onAsk:v=>{close();ctx.prepare(v.slice(0,4000));}}));show("code","Nexus Codex",body,more);}
 function canvas(value){const incoming=typeof value==="string";const initial=incoming?{title:"Respuesta de Nexus AI",text:value}:prefs.canvasDraft;const body=createCanvas({initial,onChange:v=>save("canvasDraft",v),onAsk:v=>{close();ctx.prepare(v.slice(0,4000));}});show("canvas","Canvas",body,more);}
 function summary(value){const body=createSummary({initial:typeof value==="string"?value:ctx.conversationText(),onUse:v=>{close();ctx.prepare(v.slice(0,4000));},onCanvas:v=>canvas(v)});show("summary","Resúmenes",body,more);}
 function imageStudio(){const body=createImageStudio({});const wrap=make("div","screen-stack");wrap.append(card(row("image","Nexus Vision Mini","Generación neuronal de píxeles",visionStudio),row("image","Nexus Vision Pro","Generación desde texto con modelo preentrenado",()=>advancedModel("image",imageStudio))),body);show("image-create","Crear imágenes",wrap,images);}
 function visionStudio(){show("vision","Nexus Vision Mini",createVisionStudio(),images);}
 function developer(){show("developer","API y desarrolladores",createDeveloperPanel(),settings);}
  function sitePanel(){const body=make("div","screen-stack"),input=make("textarea","code-editor"),p=txt("Crea una página HTML estática y descarga el archivo. La vista no ejecuta scripts ni carga recursos externos.");input.setAttribute("aria-label","Editor HTML");input.value=prefs.siteDraft||"<h1>Mi sitio</h1>";input.maxLength=30000;const frame=make("iframe","site-preview");frame.title="Vista del sitio";frame.setAttribute("sandbox","");frame.hidden=true;body.append(input,btn("Vista previa",()=>{save("siteDraft",input.value);frame.srcdoc=safeHtmlPreview(input.value);frame.hidden=false;}),frame,btn("Descargar HTML",()=>saveText(input.value,"nexus-site.html","text/html"),"screen-primary"),p);show("sites","Sites",body,more);}
 function next(){
  ctx.closeMenu();
  const panel=createCommunication({send:ctx.askVoice,getPreferences:preferences,onTranscript:t=>{const value=applyDictionary(t);recordDictation(value);return value;},stopGeneration:ctx.stopGeneration});
  const body=make("div","screen-stack");body.append(panel.element,btn("Escribir a Nexus Live",()=>{close();ctx.newChat();ctx.prepare("");}),btn("Configurar voz",voice),btn("Transcribir audio con Whisper",()=>advancedModel("voice",next)));show("next","Nexus Live",body,close);communication=panel;
 }
 function settings(){
  ctx.closeMenu(); const wrap=make("div","settings-menu");
  const label=user?(user.displayName||user.email||"Mi cuenta"):(prefs.name||"Invitado");
  const groups=[
   [[ "account","Cuenta",label,account ],["switch","Cambiar de cuenta","",switchAccount],["spark","Plan gratuito","Nexus AI",usage]],
   [["spark","Personalizar Nexus AI","Personalidad, memoria, complementos y más",personalize]],
   [["gear","General","",general],["chart","Uso y límites","",usage],["bell","Notificaciones","",notifications],["voice","Voz","",voice],["shield","Seguridad","",safety],["lock","Seguridad e inicio de sesión","",security],["code","Código y herramientas","",tools],["lock","API y desarrolladores","",developer],["disk","Almacenamiento","",storage],["shield","Centro de privacidad","",privacy],["history","Historial y datos","",history]]
  ];
  for(const group of groups){wrap.append(card(...group.map(args=>row(...args))));}
  const search=field("Buscar en Configuración","search");search.oninput=()=>{let q=search.value.trim().toLowerCase();for(const c of wrap.querySelectorAll(".screen-card")){let n=0;for(const r of c.children){r.hidden=!!q&&!r.textContent.toLowerCase().includes(q);if(!r.hidden)n++;}c.hidden=!n;}};
  const inner=show("settings","Configuración",wrap,close);const searchBox=make("div","settings-search");searchBox.append(ico("search"),search);root.append(searchBox);
  if(ctx.hosted&&!session)getCloud().then(()=>{if(page==="settings"&&shell.open)settings();}).catch(()=>{});
 }
 async function account(){
  ctx.closeMenu();let p=txt("Puedes usar Nexus AI como invitado o acceder a una cuenta.");
  if(ctx.hosted){try{await getCloud();}catch{const body=make("div","screen-stack");body.append(txt("No se pudo comprobar tu sesión. Tus datos no se han borrado. Comprueba la conexión y vuelve a intentarlo."),btn("Reintentar",account,"screen-primary"));show("account","Cuenta",body);return;}}
  if(!user){welcome();return;}
  const body=make("div","screen-stack");const hero=make("div","profile-hero"),avatar=make("div","profile-avatar",(user.displayName||prefs.name||user.email||"N").slice(0,1).toUpperCase());
  if(prefs.avatar){const img=make("img");img.src=prefs.avatar;img.alt="Foto de perfil";avatar.replaceChildren(img);}
  const edit=btn("Editar perfil",()=>profile(false),"screen-outline");hero.append(avatar,make("h3","",user.displayName||prefs.name||"Cuenta Nexus"),edit);body.append(hero);
  body.append(card(row("mail","Correo electrónico",user.email||"Sin correo vinculado"),row("phone","Número de teléfono",user.phoneNumber||"Sin número vinculado"),row("account","Edad",prefs.age||"No indicada"),row("spark","Plan","Gratuito")));
  body.append(card(row("lock","Seguridad e inicio de sesión","Métodos vinculados",security),row("exit","Cerrar sesión","",async()=>{if(!confirm("¿Cerrar sesión de Nexus AI en este dispositivo?"))return;await cloud.logout();applyIdentity(null);welcome();})));
  body.append(p);show("account","Cuenta",body);
 }
 function welcome(){
  ctx.closeMenu();const body=make("div","auth-welcome"),brand=make("div","auth-brand"),orbit=make("div","orbit");orbit.setAttribute("aria-hidden","true");brand.append(orbit,make("h1","","Nexus AI"));body.append(brand);
  const actions=make("div","auth-welcome-actions"),p=txt("Chatea, escribe y crea en tu dispositivo.");actions.append(p);
  const google=btn("Continuar con Google",()=>{},"screen-primary");google.onclick=doAction(google,p,async()=>{const api=await getCloud();const u=await api.login("google");if(u)await afterLogin(u);});
  const other=btn("Inicia sesión de otra forma",()=>loginMethods(),"screen-outline");
  if(ctx.hosted)actions.append(google,other);actions.append(btn("Continuar como invitado",()=>{ctx.visit();close();},"screen-outline"));
  const foot=make("div","policy-links");foot.append(btn("Condiciones de uso",()=>legal("usage"),"link-button"),btn("Privacidad",privacy,"link-button"));actions.append(foot);body.append(actions);
  show("welcome","",body,()=>{ctx.visit();close();});
 }
 async function afterLogin(u){
  applyIdentity(u);ctx.visit();let seen=false;try{seen=localStorage.getItem("nexus-profile-seen:"+u.uid);}catch{}
  if(!seen)profile(true);else account();
 }
 function loginMethods(){
  const body=make("div","screen-stack auth-methods");const img=make("img","auth-logo");img.src="./nexus-logo.svg?v=19";img.alt="";
  body.append(img,make("h3","auth-heading","Inicia sesión o regístrate"),txt("Accede a tu cuenta para guardar una copia privada de tus conversaciones."));
  const p=txt("");const email=field("Correo electrónico","email");email.required=true;email.autocomplete="email";
  body.append(email,btn("Continuar",()=>{if(email.reportValidity())emailPassword(email.value.trim(),false);},"screen-primary"));
  body.append(btn("Crear una cuenta con correo",()=>{if(email.reportValidity())emailPassword(email.value.trim(),true);},"screen-outline"));
  body.append(make("div","screen-divider","o"));
  for(const [method,label] of [["google","Google"],["github","GitHub"],["facebook","Facebook"]]){const b=btn("Continuar con "+label,()=>{},"screen-outline");b.onclick=doAction(b,p,async()=>{const api=await getCloud();const u=await api.login(method);if(u)await afterLogin(u);});body.append(b);}
  body.append(row("phone","Continuar con el teléfono","SMS no disponibles sin facturación",()=>show("phone","Teléfono",txt("Firebase exige vincular una cuenta de facturación para enviar SMS reales. Nexus AI sigue en el plan gratuito."),loginMethods)),p);
  const foot=make("div","policy-links");foot.append(btn("Condiciones de uso",()=>legal("usage"),"link-button"),btn("Privacidad",privacy,"link-button"));body.append(foot);
  show("login","Acceso",body,welcome);
 }
 function emailPassword(email,register){
  const body=make("div","screen-stack auth-methods"),p=txt("");
  body.append(make("h3","auth-heading",register?"Crea tu cuenta":"Ingresa tu contraseña"),txt(email));
  const password=field("Contraseña","password");password.required=true;password.minLength=6;password.autocomplete=register?"new-password":"current-password";body.append(password);
  const next=btn(register?"Crear cuenta":"Iniciar sesión",()=>{},"screen-primary");next.onclick=doAction(next,p,async()=>{if(!password.reportValidity())return;const api=await getCloud();const pwd=password.value;password.value="";const u=await api.emailLogin(email,pwd,register);await afterLogin(u);});body.append(next);
  if(!register){const reset=btn("Olvidé mi contraseña",()=>{},"screen-outline");reset.onclick=doAction(reset,p,async()=>{try{await (await getCloud()).resetPassword(email);}catch(e){if(e.code!=="auth/user-not-found")throw e;}status(p,"Si la cuenta existe, recibirás las instrucciones de recuperación.");});body.append(reset);}
  body.append(p);show("password",register?"Registro":"Acceso",body,loginMethods);
 }
 function profile(first){
  const body=make("div","screen-stack"),p=txt(""),name=field("Nombre completo","text",user?.displayName||prefs.name);name.maxLength=80;name.required=true;
  const age=make("select","screen-input");age.setAttribute("aria-label","Edad (opcional)");for(const v of ["","Menor de 18 años","18 años o más","Prefiero no indicarla"]){const o=make("option","",v||"Edad (opcional)");o.value=v;age.append(o);}age.value=prefs.age;
  const heading=make("h3","auth-heading",first?"Cuéntanos sobre ti.":"Editar perfil");body.append(heading,name,age);
  const file=make("input","sr-only");file.type="file";file.accept="image/png,image/jpeg,image/webp";file.onchange=async()=>{const f=file.files[0];if(!f)return;if(f.size>2_000_000){p.textContent="Elige una imagen de hasta 2 MB.";return;}try{const bitmap=await createImageBitmap(f),canvas=make("canvas");canvas.width=128;canvas.height=128;const dc=canvas.getContext("2d"),scale=Math.max(128/bitmap.width,128/bitmap.height);dc.drawImage(bitmap,(128-bitmap.width*scale)/2,(128-bitmap.height*scale)/2,bitmap.width*scale,bitmap.height*scale);bitmap.close();save("avatar",canvas.toDataURL("image/jpeg",0.8));p.textContent="Foto local actualizada.";}catch{p.textContent="No se pudo abrir la imagen.";}};body.append(file,btn("Cambiar foto del perfil",()=>file.click(),"screen-outline"));
  body.append(txt("Tu edad y foto elegida se guardan solo en este navegador. La edad es opcional y no se considera verificada."));
  const next=btn(first?"Empezar a chatear":"Guardar",()=>{},"screen-primary");next.onclick=doAction(next,p,async()=>{if(!name.reportValidity())return;const v=name.value.trim();if(!v)return; if(user&&session)await session.auth.updateProfile(user,{displayName:v});save("name",v);save("age",age.value);if(user)try{localStorage.setItem("nexus-profile-seen:"+user.uid,"1");}catch{}if(first)notifications(true);else account();});body.append(next,p);
  show("profile",first?"Tu perfil":"Editar perfil",body,first?()=>{ctx.visit();close();}:account);
 }
 async function switchAccount(){
  if(ctx.isBusy()){ctx.notice("Espera a que termine la respuesta.");return;}
  if(ctx.hosted){try{await getCloud();}catch{}}
  if(user){if(!confirm("¿Cambiar de cuenta? El historial local de esta cuenta se conservará separado."))return;await cloud.logout();applyIdentity(null);}
  welcome();
 }
 function personalize(){
  const wrap=make("div","screen-stack");
  wrap.append(card(row("spark","Complementos","2 herramientas disponibles",tools),row("history","Memoria",prefs.context?"Contexto activo":"Contexto desactivado",memory),row("account","Comportamiento","Personalización local",behavior)));
  wrap.append(card(...["Correo electrónico","Calendario","Contactos","Contraseñas"].map(label=>row(label==="Correo electrónico"?"mail":"lock",label,"No conectado",()=>infoPage(label,"Esta integración aún no está habilitada. El inicio con Google no concede permisos de correo, calendario, contactos ni contraseñas. No se solicitan credenciales.",personalize)))));
  wrap.append(card(row("search","Navegador","Abrir búsquedas por decisión del usuario",browserTools),row("account","Ubicación","Permiso a petición",locationPage)));show("personalize","Personalizar",wrap);
 }
 function memory(){const b=make("div","screen-stack");b.append(card(toggle("history","Contexto de conversación","Usa los mensajes recientes del mismo chat.","context")),txt("No existe memoria global entrenada sobre tus conversaciones. Puedes eliminar el contexto guardado gestionando el historial."),btn("Administrar historial",history));show("memory","Memoria",b,personalize);}
 function behavior(){const name=field("Apodo","text",prefs.name);name.maxLength=80;name.onchange=()=>save("name",name.value.trim());show("behavior","Comportamiento",card(row("account","Cómo quieres que te llamemos","Saludo local"),name,toggle("spark","Sugerencias en la pantalla de inicio","Muestra accesos rápidos.","suggestions"),row("info","Estilo de respuesta","El modelo experimental no admite estilos de razonamiento configurables.")),personalize);}
 function browserTools(){const body=make("div","screen-stack"),q=field("Buscar en Google","search");body.append(txt("Abre una búsqueda externa únicamente al pulsar el botón. No se comparte el historial de tus chats."),q,btn("Abrir búsqueda",()=>{if(q.value.trim())window.open("https://www.google.com/search?q="+encodeURIComponent(q.value.trim()),"_blank","noopener,noreferrer");},"screen-primary"));show("browse","Navegador",body,personalize);}
 function locationPage(){const body=make("div","screen-stack"),p=txt("Tu navegador pedirá permiso. La ubicación no se guarda ni se envía a Nexus AI.");body.append(p,btn("Consultar ubicación aproximada",()=>{if(!navigator.geolocation){p.textContent="Ubicación no disponible.";return;}navigator.geolocation.getCurrentPosition(x=>{p.textContent="Coordenadas aproximadas: "+x.coords.latitude.toFixed(2)+", "+x.coords.longitude.toFixed(2)+". No guardadas.";},()=>p.textContent="Permiso no concedido o ubicación no disponible.",{enableHighAccuracy:false,timeout:10000,maximumAge:0});},"screen-primary"));show("location","Ubicación",body,personalize);}
 function referencePhotos(){const body=make("div","screen-stack"),p=txt("Fotos locales de referencia. El generador de imágenes aún no está disponible; ninguna foto se envía ni se utiliza para entrenar."),grid=make("div","reference-grid");for(const [i,url] of (prefs.referenceImages||[]).entries()){const item=make("div","reference-item"),img=make("img");img.src=url;img.alt="Referencia "+(i+1);item.append(img,btn("Quitar",()=>{save("referenceImages",prefs.referenceImages.filter((_,n)=>i!==n));referencePhotos();},"screen-outline"));grid.append(item);}const f=make("input","sr-only");f.type="file";f.accept="image/png,image/jpeg,image/webp";f.onchange=async()=>{const image=f.files[0];if(!image)return;if(image.size>2_000_000||prefs.referenceImages.length>=3){p.textContent="Hasta tres imágenes de 2 MB cada una.";return;}try{const b=await createImageBitmap(image);const c=make("canvas");const scale=Math.min(1,256/Math.max(b.width,b.height));c.width=Math.max(1,Math.round(b.width*scale));c.height=Math.max(1,Math.round(b.height*scale));c.getContext("2d").drawImage(b,0,0,c.width,c.height);b.close();save("referenceImages",[...prefs.referenceImages,c.toDataURL("image/jpeg",.75)]);referencePhotos();}catch{p.textContent="No fue posible abrir la imagen.";}};body.append(p,grid,f,btn("Agregar foto de referencia",()=>f.click(),"screen-primary"));show("refs","Fotos de referencia",body,general);}
 function general(){
  const body=make("div","screen-stack"),name=field("Apodo","text",prefs.name);name.maxLength=80;name.onchange=()=>save("name",name.value.trim());
  body.append(card(choice("Pantalla de inicio",[["last","Última utilizada"],["new","Nueva conversación"]],"startScreen")),card(choice("Apariencia",[["dark","Oscuro"],["light","Claro"],["system","Sistema"]],"theme")),section("Apodo",card(name)),card(row("gear","Idioma de la aplicación","Español"),choice("Tamaño del texto",[["small","Pequeño"],["normal","Normal"],["large","Grande"]],"textSize")),card(row("account","Fotos de referencia",prefs.referenceImages.length+" guardadas",referencePhotos)),card(toggle("gear","Respuesta táctil","Vibración breve si el dispositivo la admite.","haptic"),toggle("spark","Animaciones suaves","", "motion")));
  body.append(section("Inteligencia",card(row("spark","Modelos y modos disponibles","Seleccionar el modelo activo",models),row("image","Respuestas visuales","Modelos visuales propios y Stable Diffusion",imageStudio),unavailable("Mostrar predicciones","No se generan predicciones del teclado.",general),toggle("spark","Sugerencias en la pantalla de inicio","", "suggestions")),card(row("search","Búsqueda en la web","Abrir Google manualmente",browserTools),unavailable("Inteligencia superior automática","Los modelos avanzados se seleccionan manualmente; no se cambia de modelo sin permiso.",general),unavailable("Buscar en Espacio","No hay espacios conectados.",general))));
  show("general","General",body);
 }
 function usage(){const h=ctx.getHistory(),all=h.chats.reduce((sum,c)=>sum+c.turns.length,0),body=make("div","screen-stack");body.append(section("Límites del plan",card(row("spark","Plan gratuito","Sin cobro por consulta local"),indicator("Conversaciones guardadas",h.chats.length,35,"Límite local de esta cuenta."),row("history","Mensajes guardados",all+" turnos · máximo 80 por chat"))),section("Modelo y procesamiento",card(row("chart","Procesamiento","CPU de este dispositivo"),row("gear","Modelo actual",modelDisplayName(prefs.modelId)+" · "+selectedModel().parameters.toLocaleString("es")+" parámetros",models),row("info","Ventana de contexto",selectedModel().kind==="external"?"Motor local · hasta 4096 tokens":"96 tokens"),row("disk","Copia privada","Máximo 650 KB por cuenta"))),section("Créditos",card(row("spark","No hay créditos de pago","El modelo se ejecuta localmente."))));show("usage","Uso y límites",body);}
 function notifications(first=false){
  const body=make("div","screen-stack"),permission=typeof Notification==="undefined"?"No disponible":Notification.permission==="granted"?"Permitidas":"Desactivadas en el dispositivo",p=txt("Las notificaciones no funcionan con la página cerrada. Solicita permiso para avisos de respuestas terminadas.");
  const allow=btn(first?"Permitir":"Administrar notificaciones",async()=>{if(typeof Notification==="undefined")return;try{const perm=await Notification.requestPermission();save("notifications",perm==="granted");p.textContent=perm==="granted"?"Notificaciones permitidas.":"Permiso no concedido.";if(first)close();else notifications();}catch{p.textContent="No fue posible pedir el permiso."}}, "screen-primary");
  if(first){const symbol=make("div","notification-symbol");symbol.append(ico("bell"));body.append(symbol,make("h3","auth-heading","Deja que Nexus AI te avise cuando termine"),p,allow,btn("No permitir",()=>{save("notifications",false);close();},"screen-outline"));}
  else{const top=make("div","screen-alert");top.append(make("h3","","Notificaciones: "+permission),p,allow);body.append(top,card(toggle("bell","Respuestas","Avisos locales de respuestas completadas.","notifyResponses"),...["Biblioteca","Chats grupales","Código remoto","Consejos personalizados","Asistentes","Marketing","Proyectos","Salud","Tareas","Uso"].map(l=>unavailable(l,"No hay avisos de este tipo en la versión actual.",notifications))));}
  show("notifications","Notificaciones",body,first?close:settings);
 }
 function dictPage(){const body=make("div","screen-stack"),from=field("Texto reconocido"),to=field("Reemplazar por");body.append(txt("Diccionario local: reemplaza palabras exactas al terminar el dictado."),from,to,btn("Agregar reemplazo",()=>{if(from.value.trim()&&to.value.trim()&&prefs.dictionary.length<50){save("dictionary",[...prefs.dictionary,{from:from.value.trim().slice(0,80),to:to.value.trim().slice(0,80)}]);dictPage();}},"screen-primary"));for(const [i,x] of prefs.dictionary.entries())body.append(card(row("voice",x.from,x.to,()=>{if(confirm("¿Quitar este reemplazo?")){save("dictionary",prefs.dictionary.filter((_,n)=>n!==i));dictPage();}})));show("dictionary","Diccionario",body,voice);}
 function dictLog(){const body=make("div","screen-stack");body.append(card(toggle("history","Conservar transcripciones","Solo texto, no audio. Hasta 30 entradas.","dictationHistory")));for(const x of prefs.dictationLog)body.append(card(row("voice",x.text,new Date(x.at).toLocaleString("es"))));body.append(btn("Borrar historial de dictado",()=>{if(confirm("¿Borrar todas las transcripciones?")){save("dictationLog",[]);dictLog();}}));show("dictlog","Historial de dictado",body,voice);}
 function voice(){const body=make("div","screen-stack"),v=make("input","screen-range");v.type="range";v.min=".75";v.max="1.35";v.step=".05";v.value=prefs.voiceRate;v.setAttribute("aria-label","Velocidad de lectura");v.oninput=()=>save("voiceRate",Number(v.value));
 const voices=window.speechSynthesis?.getVoices().filter(x=>x.localService&&x.lang.toLowerCase().startsWith("es"))||[];const voiceOptions=[["","Automática"],...voices.map(x=>[x.voiceURI,x.name])];
 body.append(card(choice("Voz",voiceOptions,"voiceURI"),choice("Idioma de voz",[["es-ES","Español (España)"],["es-EC","Español (Ecuador)"],["es-MX","Español (México)"]],"voiceLang"),row("voice","Diccionario","",dictPage),row("history","Historial de dictado","",dictLog)),card(row("voice","Velocidad de lectura",ctx.voiceAvailable()?"Voz local disponible":"Sin voz local disponible"),v,row("voice","Leer respuestas en voz alta","",()=>{close();ctx.toggleVoice();})),card(row("voice","Conversaciones en segundo plano","Permiso opcional en Nexus Live",next)),card(unavailable("Usar como asistente predeterminado","Requiere una aplicación nativa del dispositivo.",voice)));show("voice","Voz",body);}
 function safety(){const body=make("div","screen-stack");body.append(card(toggle("shield","Reducir contenido sensible","Filtro básico local de palabras. No sustituye una moderación profesional.","safeMode")),txt("El filtro es limitado y no garantiza que todas las respuestas sean adecuadas."),card(row("account","Contacto de confianza","Guardar un contacto local",trustedContact)),txt("Nexus no llama ni envía mensajes automáticamente a este contacto."),card(row("lock","Controles parentales","No hay vinculación remota de familia",()=>infoPage("Controles parentales","No hay cuentas familiares vinculadas ni control remoto. Las preferencias locales pueden cambiarse desde el dispositivo y no equivalen a control parental.",safety))));show("safety","Seguridad",body);}
 function trustedContact(){const body=make("div","screen-stack"),name=field("Nombre del contacto","text",prefs.trustedName),phone=field("Número de teléfono","tel",prefs.trustedPhone),p=txt("Información solo local. Nexus no enviará avisos ni llamará automáticamente.");name.maxLength=80;phone.maxLength=32;body.append(p,name,phone,btn("Guardar contacto",()=>{const n=phone.value.trim();if(n&&!/^\+?[0-9 ()-]{5,32}$/.test(n)){p.textContent="Número inválido.";return;}save("trustedName",name.value.trim());save("trustedPhone",n);p.textContent="Contacto guardado localmente.";},"screen-primary"),btn("Quitar contacto",()=>{save("trustedName","");save("trustedPhone","");trustedContact();}));show("trusted","Contacto de confianza",body,safety);}
 async function security(){
  const body=make("div","screen-stack"),p=txt("Administra los métodos de acceso de tu cuenta.");
  body.append(section("Chats bloqueados",card(unavailable("PIN de la cuenta","El almacenamiento local aún no ofrece una caja cifrada con PIN.",security))),section("Autenticación multifactor",card(unavailable("Aplicación de autenticación","Requiere configurar Identity Platform y sus métodos de verificación.",security))),section("Sesiones",card(row("account","Sesiones activas","Conexiones de Nexus AI en tiempo real",sessions),unavailable("Requerir desbloqueo del dispositivo","La biometría requiere una integración segura del sistema.",security)),txt("Las conexiones abiertas no equivalen a todas las sesiones de Firebase. No se puede revocar otras sesiones desde este navegador.")),section("Seguridad avanzada",card(row("shield","Seguridad avanzada de la cuenta","Proveedores y verificación",providerSettings),row("shield","Modo restringido","Reducir contenido sensible",safety))),p);
  body.append(txt("Tu sesión se recuerda en este navegador hasta que cierres sesión, borres los datos del sitio o Firebase revoque el acceso por seguridad."));
  show("security","Seguridad e inicio de sesión",body);
 }
 async function providerSettings(){const body=make("div","screen-stack"),p=txt("Métodos vinculados a la cuenta.");body.append(p);show("providers","Métodos de acceso",body,security);try{await getCloud();if(!user){body.append(btn("Iniciar sesión",welcome,"screen-primary"));return;}const linked=new Set(user.providerData.map(x=>x.providerId));for(const [m,l] of [["google","Google"],["github","GitHub"],["facebook","Facebook"]]){const on=linked.has(m+".com");body.append(card(row("lock",l,on?"Vinculado":"No vinculado",on?undefined:async()=>{try{await cloud.linkProvider(m);providerSettings();}catch(e){p.textContent=e.message;}})));}if(user.email&&!user.emailVerified)body.append(btn("Enviar verificación de correo",async()=>{try{await cloud.resendVerification();p.textContent="Revisa tu correo.";}catch(e){p.textContent=e.message;}}));body.append(card(row("phone","Teléfono",user.phoneNumber||"SMS no disponibles en Spark"),row("shield","Contraseña","Restablece el acceso desde tu correo",()=>{if(user.email&&confirm("¿Enviar un enlace de recuperación a tu correo?"))cloud.resetPassword(user.email).then(()=>p.textContent="Revisa tu correo.").catch(e=>p.textContent=e.message);}),row("exit","Cambiar de cuenta","",switchAccount)));}catch(e){p.textContent=e.message;}}
 async function sessions(){const body=make("div","screen-stack"),p=txt("Consultando conexiones activas…");body.append(p);show("sessions","Sesiones activas",body,security);try{await getCloud();if(!user){p.textContent="Inicia sesión para consultar las conexiones de tu cuenta.";body.append(btn("Iniciar sesión",welcome,"screen-primary"));return;}const times=await cloud.activeConnections();p.textContent=times.length+" conexiones en línea de Nexus AI. No incluye sesiones sin conexión.";for(const time of times)body.append(card(row("account","Conexión activa",new Date(time).toLocaleString("es"))));body.append(btn("Cerrar sesión actual",()=>{if(confirm("¿Cerrar sesión de este dispositivo?"))cloud.logout().then(()=>{ctx.changeScope(null);user=null;welcome();}).catch(e=>p.textContent=e.message);},"screen-outline"));}catch(e){p.textContent=e.message;}}
 function tools(){const body=make("div","screen-stack");body.append(section("Conexiones",card(unavailable("Cloud","No existe ejecución remota ni conexión con Codex.",tools),unavailable("Agregar conexión","No hay servicio remoto que conectar.",tools))),section("Entornos",card(unavailable("Administrar entornos en la nube","No hay entornos remotos de Nexus AI.",tools))),section("Herramientas locales",card(row("code","Editor y programación","Editor local",codePanel),row("history","Canvas","Documentos editables",()=>canvas()),row("history","Resúmenes","Texto local",()=>summary()),row("lock","API y desarrolladores","Servidor local",developer),row("code","Calculadora","Cálculos locales",()=>{close();ctx.openTools();}),row("disk","Adjuntar texto","Hasta 200 KB para resumen local",()=>{close();ctx.openTools();})),txt("El modelo experimental no ejecuta comandos de shell ni puede acceder a archivos del sistema.")));show("tools","Código y herramientas",body);}
 async function storage(){const h=ctx.getHistory(),body=make("div","screen-stack"),total=dataBytes(h),pic=dataBytes(prefs.referenceImages||[])+dataBytes(prefs.avatar||""),title=make("h3","storage-amount",bytes(total+pic)+" de datos de esta cuenta en el navegador");body.append(title,card(row("disk","Archivos",bytes(total)+" de historial",history),row("account","Imágenes",bytes(pic)+" locales",referencePhotos),row("disk","Modelo descargado","Aproximadamente 1 MB; disponible sin conexión")));const p=txt("La cuota del navegador depende del sistema; no existe una cuota de 20 GB por cuenta.");body.append(p);show("storage","Almacenamiento",body);try{const x=await navigator.storage.estimate();if(x.quota&&Number.isFinite(x.usage)){title.textContent=bytes(x.usage)+" usados en este sitio";const bar=make("progress");bar.max=x.quota;bar.value=x.usage;bar.setAttribute("aria-label","Almacenamiento del sitio");title.after(bar,txt("Cuota estimada del navegador: "+bytes(x.quota)+". Incluye todas las cuentas y datos del sitio."));}}catch{}}
 function archived(){const body=make("div","screen-stack"),list=ctx.getHistory().chats.filter(c=>c.archived);if(!list.length)body.append(txt("No tienes chats archivados."));for(const c of list){body.append(card(row("history",c.title,"Desarchivar conversación",()=>{ctx.unarchive(c.id);archived();})));}show("archive","Chats archivados",body,history);}
 function history(){const body=make("div","screen-stack"),p=txt("Tus conversaciones no se usan automáticamente para entrenar ni se suben sin tu decisión.");
  body.append(card(row("shield","Mejorar el modelo para todos","Desactivado · los chats no se recopilan para entrenamiento"),row("disk","Exportar datos","Descargar historial JSON",()=>blobDownload(ctx.getHistory())),row("exit","Eliminar cuenta Nexus","Requiere volver a autenticarte",deleteAccount)),txt("Nexus no recopila grabaciones de voz ni video para entrenamiento."),
   section("Voz",card(row("voice","Incluye tus grabaciones de audio","Desactivado · no se guardan grabaciones"),row("voice","Incluye tus grabaciones de video","Desactivado · no se graba video"))),
   section("Ejecución de código",card(row("code","Acceso a la red","No disponible: no hay ejecución de shell"))),
   section("Aplicaciones con acceso",card(row("lock","Ninguna aplicación tiene acceso a tus contactos","Los proveedores de inicio de sesión no son complementos de datos."))),
   section("Historial del chat",card(row("history","Ver chats archivados","",archived),row("history","Archivar el historial del chat","Conservar sin mostrar en la barra lateral",()=>{if(!ctx.isBusy()&&confirm("¿Archivar todas las conversaciones?")){ctx.archiveAll();p.textContent="Historial archivado.";}}),row("history","Borrar el historial del chat","Solo esta cuenta o invitado",()=>{if(!ctx.isBusy()&&confirm("¿Eliminar todo el historial de esta cuenta? Si sincronizas, también se borrará en Firestore.")){ctx.clearHistory();p.textContent="Historial eliminado en este dispositivo.";}}))),p);
  if(ctx.hosted&&user){
   const owner=user.uid;
   const detail=txt(syncButton.textContent==="Sincronizar chats"?"Sincronización desactivada":syncButton.textContent);
   detail.id="sync-detail";
   const control=row("disk",sync.enabled()?"Desactivar sincronización":"Activar sincronización",
    "Guarda y restaura tus chats en Firestore en los dispositivos que actives. Los cambios y borrados se comparten. No hay cifrado de extremo a extremo.",async()=>{
      if(owner!==user?.uid)return;
      if(sync.enabled())sync.disable();
      else{
       if(!confirm("¿Sincronizar los chats actuales y futuros de esta cuenta con Firestore? Los cambios y borrados se aplicarán en tus dispositivos sincronizados."))return;
       try{await sync.start(session,cloud.validateHistory,true);}
       catch{detail.textContent="No se pudo activar la sincronización.";return;}
      }
      history();
    });
   control.id="sync-control";
   body.prepend(section("Sincronización privada",card(control),detail,
    txt("Si hay un conflicto, exporta tus datos y elige Guardar para conservar la versión local o Restaurar para usar la de Firestore. Luego vuelve a activar la sincronización.")));
   const cloudCard=card();for(const [label,fn] of [["Guardar copia privada",async()=>{const api=await getCloud();if(owner!==user?.uid)return;if(confirm("¿Reemplazar la copia privada en Firestore por tu historial actual?")){await api.saveHistory(ctx.getHistory(),owner);p.textContent="Copia guardada.";}}],["Restaurar copia privada",async()=>{const api=await getCloud();if(!user)throw Error("Primero inicia sesión.");if(!ctx.isBusy()&&confirm("¿Reemplazar el historial local con la copia de tu cuenta?")){const v=await api.loadHistory();if(owner!==user?.uid)return;if(v){ctx.restoreHistory(v);p.textContent="Historial restaurado.";}else p.textContent="No hay copia guardada.";}}],["Eliminar copia de la nube",async()=>{const api=await getCloud();if(owner!==user?.uid)return;if(confirm("¿Eliminar permanentemente la copia de Firestore?")){await api.eraseHistory(owner);p.textContent="Copia eliminada.";}}]]){const b=row("disk",label,"",()=>{});b.onclick=doAction(b,p,async()=>{
    if(owner!==user?.uid)return;
    if(sync.enabled()){p.textContent="Desactiva la sincronización antes de administrar la copia manual.";return;}
    await fn();
   });cloudCard.append(b);}body.append(section("Nube privada",cloudCard));}
  show("history","Historial y datos",body);
 }
 async function deleteAccount(){
  const body=make("div","screen-stack"),p=txt("Para eliminar tu cuenta se requiere una verificación reciente y una confirmación escrita. El historial local y copia privada de esta cuenta se eliminarán. No afecta a tu cuenta del proveedor externo.");
  body.append(p);show("delete","Eliminar cuenta Nexus",body,history);
  try{await getCloud();if(!user){body.append(txt("Inicia sesión para administrar tu cuenta."),btn("Iniciar sesión",welcome));return;}const select=make("select","screen-input");select.setAttribute("aria-label","Volver a verificar con");for(const id of user.providerData.map(x=>x.providerId).filter(x=>["password","google.com","github.com","facebook.com"].includes(x))){const o=make("option","",id==="password"?"Correo y contraseña":id.split(".")[0]);o.value=id;select.append(o);}if(!select.options.length)throw Error("Método de verificación no compatible.");const password=field("Contraseña","password");password.autocomplete="current-password";const confirmText=field("Escribe ELIMINAR");password.hidden=select.value!=="password";select.onchange=()=>password.hidden=select.value!=="password";body.append(select,password,confirmText);const action=btn("Eliminar cuenta permanentemente",()=>{},"screen-danger");action.onclick=doAction(action,p,async()=>{if(confirmText.value!=="ELIMINAR"||ctx.isBusy())throw Error("Escribe ELIMINAR y espera a que terminen las respuestas.");const uid=user.uid,pwd=password.value;password.value="";sync.disable();await cloud.deleteIdentityAccount(select.value,pwd);ctx.changeScope(null);ctx.eraseAccountLocal(uid);try{localStorage.removeItem(key+":"+uid);localStorage.removeItem("nexus-profile-seen:"+uid);}catch{}user=null;p.textContent="Cuenta Nexus eliminada.";welcome();});body.append(action);}catch(e){p.textContent=e.message;}
 }
 function privacy(){const body=make("div","screen-stack"),hero=make("div","privacy-hero"),symbol=make("div","privacy-icon");symbol.append(ico("shield"));hero.append(symbol,make("h3","","Centro de privacidad"),txt("Respuestas claras sobre privacidad. Controla tus datos y las opciones de tu cuenta."));body.append(hero,section("Explora tus opciones",card(row("history","Chats y anuncios personalizados","Nexus no muestra anuncios personalizados",()=>infoPage("Chats y anuncios","No hay publicidad ni personalización publicitaria en esta versión.",privacy)),row("shield","Privacidad del chat","",()=>infoPage("Privacidad del chat","Las respuestas se generan localmente. Los mensajes quedan en el navegador y se copian a Firestore al guardar una copia o activar la sincronización. La nube no usa cifrado de extremo a extremo.",privacy)),row("disk","Uso y acceso a datos","",history))),section("Nuestro enfoque sobre la privacidad",card(row("lock","Procesamiento local","No se transmite la consulta para generar la respuesta"),row("shield","Acceso privado","Las reglas de Firebase restringen copias y presencia al UID correspondiente"))),section("Obtén información y actúa",card(row("info","Cómo aprende Nexus AI","",()=>infoPage("Mejora del modelo","El modelo experimental se entrena con datos públicos y ejemplos creados para el proyecto, no con tus chats privados.",privacy)),row("info","Protege tu cuenta","",security))),section("Recursos útiles",card(row("shield","Información de privacidad","",()=>infoPage("Información de privacidad","La cuenta de Firebase y los proveedores procesan identidad, y la copia opcional se guarda en Firestore. Puedes exportar, borrar y gestionar los datos desde Historial y datos. Estas son notas del prototipo, no documentación legal definitiva.",privacy)),row("history","Gestionar o eliminar datos","",history),row("info","Centro de ayuda","",about),row("info","Cómo funciona la mejora del modelo","",()=>infoPage("Entrenamiento","El entrenamiento usa corpus separados y no recopila conversaciones privadas.",privacy)))));show("privacy","Centro de privacidad",body);}
 function legal(){show("legal","Condiciones de uso",txt("Nexus AI es un modelo experimental gratuito. Sus respuestas pueden ser incorrectas. No introduzcas contraseñas, códigos de verificación ni datos sensibles. Estas son notas de uso del prototipo, no condiciones legales definitivas."),welcome);}
 function about(){show("about","Acerca de Nexus AI",card(row("info","Versión","Web v21 · "+modelDisplayName(prefs.modelId),models),row("info","Procesamiento","Local en el navegador"),row("shield","Privacidad","",privacy)),settings);}
 const syncUser=async()=>{if(!ctx.hosted)return false;try{await getCloud();return Boolean(user);}catch{return null;}};
 setScope(null);
 return {sync,settings,account,welcome,syncUser,setUser:u=>{user=u;},profile,more,next,plugins,projects,images,space,codePanel,canvas,summary,imageStudio,visionStudio,developer,models,communicationActive:()=>!!communication?.active,receiveVoice:text=>communication?.receive(text)};
}
