// Nexus AI account and preferences: device-local settings, real OAuth through
// Firebase, no enumeration of the device's accounts and no extra scopes.
const key="nexus-ai-prefs-v1";
const defaults={name:"",age:"",context:true,suggestions:false,motion:true,textSize:"normal",voiceRate:1,notifications:false};
let scope="guest",prefs={...defaults},user=null;
export function preferences(){return prefs;}
export function setScope(uid){scope=uid||"guest";try{prefs={...defaults,...JSON.parse(localStorage.getItem(key+":"+scope)||"{}")};}catch{prefs={...defaults};}apply();}
function apply(){document.documentElement.dataset.textSize=prefs.textSize;document.documentElement.dataset.motion=prefs.motion?"yes":"no";const h=document.querySelector("#welcome h1"),s=document.querySelector(".suggestions");if(h)h.textContent=prefs.name?"¡Hola, "+prefs.name.split(/\s+/)[0]+"! ✌️":"¡Hola! ✌️";if(s)s.hidden=!prefs.suggestions;}
function save(k,v){prefs[k]=v;try{localStorage.setItem(key+":"+scope,JSON.stringify(prefs));}catch{}apply();}
export async function notifyComplete(){
 if(!prefs.notifications||!document.hidden||typeof Notification==="undefined"||Notification.permission!=="granted")return;
 try{const r=await navigator.serviceWorker?.ready;if(r)await r.showNotification("Nexus AI",{body:"Tu respuesta está lista.",icon:"./nexus-logo.svg",tag:"nexus-response"});else new Notification("Nexus AI",{body:"Tu respuesta está lista."});}catch{}
}
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const glyphs={account:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2a8 8 0 0 1 16 0v2',switch:'M20 7v5h-5M4 17v-5h5M5 9a8 8 0 0 1 14-3l1 1M19 15a8 8 0 0 1-14 3l-1-1',spark:'M12 2l2.5 6.5L21 11l-6.5 2.5L12 20l-2.5-6.5L3 11l6.5-2.5Z',gear:'M12 3l3 2 4 1 1 4-2 3 1 4-4 2-3-2-4 2-3-2 1-4-2-3 1-4 4-1Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',chart:'M4 4h16v16H4z M6 15l4-5 3 3 4-5',bell:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4z M10 20a2 2 0 0 0 4 0',voice:'M4 10v4M8 5v14M12 2v20M16 6v12M20 9v6',shield:'M12 3 21 7v5c0 5-5 8-9 10-4-2-9-5-9-10V7z M8 12l3 3 5-6',lock:'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4M12 15v2',code:'M9 7l-5 5 5 5m6-10 5 5-5 5',disk:'M5 5h14l3 10v5H2v-5z M2 15h20M7 17h3',history:'M3 5h18v4H3z M5 9v12h14V9 M10 13h4',mail:'M3 5h18v14H3z M3 6l9 7 9-7',phone:'M5 4l4 1 1 5-2 2c1 3 3 5 6 6l2-2 5 1v4c-7 3-19-9-16-17z',exit:'M10 4H5v16h5M9 12h12m-4-4 4 4-4 4',back:'M19 12H5l6-6m-6 6 6 6',info:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 10v6m0-9h.01',search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6'};
function ico(name){const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",glyphs[name]||glyphs.info);svg.append(path);return svg;}
function btn(text,fn,cls="screen-button"){const b=make("button",cls,text);b.type="button";b.onclick=()=>fn();return b;}
function field(label,type="text",value=""){const el=make("input","screen-input");el.type=type;el.placeholder=label;el.setAttribute("aria-label",label);el.value=value;return el;}
function card(...items){const c=make("div","screen-card");c.append(...items);return c;}
function row(icon,label,detail,fn){const r=make(fn?"button":"div","screen-row");if(fn){r.type="button";r.onclick=()=>fn();}r.append(ico(icon));const t=make("div","row-label");t.append(make("span","",label));if(detail)t.append(make("small","",detail));r.append(t);if(fn){const arrow=make("span","screen-chevron","›");arrow.setAttribute("aria-hidden","true");r.append(arrow);}return r;}
function toggle(icon,label,detail,k){const r=row(icon,label,detail);const checkbox=make("input","screen-switch");checkbox.type="checkbox";checkbox.checked=!!prefs[k];checkbox.setAttribute("aria-label",label);checkbox.onchange=()=>save(k,checkbox.checked);r.append(checkbox);return r;}
function txt(value){return make("p","screen-copy",value);}
function blobDownload(value){const a=make("a");const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));a.href=u;a.download="Nexus-AI-historial.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
export function setupSettings(ctx){
 const shell=make("dialog","nexus-screen");shell.id="nexus-screen";document.body.append(shell);
 const root=make("div","screen-shell");shell.append(root);
 let page="",cloud=null,session=null,authBusy=false;
 const show=(name,title,body,back=()=>settings())=>{
  page=name;root.replaceChildren();const bar=make("header","screen-bar");
  const b=btn("",back,"screen-circle");b.setAttribute("aria-label","Volver");b.append(ico("back"));
  bar.append(b,make("h2","",title));const info=btn("",()=>about(),"screen-circle");info.setAttribute("aria-label","Información");info.append(ico("info"));bar.append(info);root.append(bar);
  const inner=make("section","screen-body");inner.append(body);root.append(inner);
  if(!shell.open)shell.showModal();inner.scrollTop=0;return inner;
 };
 const close=()=>{if(shell.open)shell.close();};
 shell.addEventListener("cancel",e=>{e.preventDefault();if(page==="settings"||page==="welcome")close();else settings();});
 async function getCloud(){if(!ctx.hosted)throw Error("Las cuentas están disponibles en la página de Firebase.");if(!cloud)cloud=await import("./cloud.mjs?v=11");session=await cloud.connect();user=session.a.currentUser;if(user)ctx.changeScope(user.uid);return cloud;}
 const status=(p,msg)=>p.textContent=msg;
 const doAction=(button,p,fn)=>async()=>{if(authBusy)return;authBusy=true;button.disabled=true;try{await fn();}catch(e){status(p,e.code==="auth/account-exists-with-different-credential"?"Este correo ya tiene una cuenta. Accede con el método original y vincula el nuevo desde Seguridad.":e.message||"No fue posible completar la operación.");}finally{button.disabled=false;authBusy=false;}};
 function settings(){
  ctx.closeMenu(); const wrap=make("div","settings-menu");
  const label=user?(user.displayName||user.email||"Mi cuenta"):(prefs.name||"Invitado");
  const groups=[
   [[ "account","Cuenta",label,account ],["switch","Cambiar de cuenta","Elegir otro inicio de sesión",switchAccount]],
   [["spark","Personalizar Nexus AI","Nombre, contexto y sugerencias",personalize]],
   [["gear","General","",general],["chart","Uso y límites","",usage],["bell","Notificaciones","",notifications],["voice","Voz","",voice],["shield","Seguridad","",security],["lock","Seguridad e inicio de sesión","",security],["code","Código y herramientas","",tools],["disk","Almacenamiento","",storage],["shield","Centro de privacidad","",privacy],["history","Historial y datos","",history]]
  ];
  for(const group of groups){wrap.append(card(...group.map(args=>row(...args))));}
  const search=field("Buscar en Configuración","search");search.oninput=()=>{let q=search.value.trim().toLowerCase();for(const c of wrap.querySelectorAll(".screen-card")){let n=0;for(const r of c.children){r.hidden=!!q&&!r.textContent.toLowerCase().includes(q);if(!r.hidden)n++;}c.hidden=!n;}};
  const inner=show("settings","Configuración",wrap,close);const searchBox=make("div","settings-search");searchBox.append(ico("search"),search);root.append(searchBox);
  if(ctx.hosted&&!session)getCloud().then(()=>{if(page==="settings"&&shell.open)settings();}).catch(()=>{});
 }
 async function account(){
  ctx.closeMenu();let p=txt("Puedes usar Nexus AI como invitado o acceder a una cuenta.");
  if(ctx.hosted){try{await getCloud();}catch{}}
  if(!user){welcome();return;}
  const body=make("div","screen-stack");const hero=make("div","profile-hero"),avatar=make("div","profile-avatar",(user.displayName||prefs.name||user.email||"N").slice(0,1).toUpperCase());
  if(prefs.avatar){const img=make("img");img.src=prefs.avatar;img.alt="Foto de perfil";avatar.replaceChildren(img);}
  const edit=btn("Editar perfil",()=>profile(false),"screen-outline");hero.append(avatar,make("h3","",user.displayName||prefs.name||"Cuenta Nexus"),edit);body.append(hero);
  body.append(card(row("mail","Correo electrónico",user.email||"Sin correo vinculado"),row("phone","Número de teléfono",user.phoneNumber||"Sin número vinculado"),row("account","Edad",prefs.age||"No indicada"),row("spark","Plan","Gratuito")));
  body.append(card(row("lock","Seguridad e inicio de sesión","Métodos vinculados",security),row("exit","Cerrar sesión","",async()=>{if(!confirm("¿Cerrar sesión de Nexus AI en este dispositivo?"))return;await cloud.logout();ctx.changeScope(null);user=null;welcome();})));
  body.append(p);show("account","Cuenta",body);
 }
 function welcome(){
  ctx.closeMenu();const body=make("div","auth-welcome"),brand=make("div","auth-brand"),img=make("img");img.src="./nexus-logo.svg";img.alt="Nexus AI";brand.append(img,make("h1","","Nexus AI"));body.append(brand);
  const actions=make("div","auth-welcome-actions"),p=txt("Tu asistente local, a tu ritmo.");actions.append(p);
  const google=btn("Continuar con Google",()=>{},"screen-primary");google.onclick=doAction(google,p,async()=>{const api=await getCloud();const u=await api.login("google");if(u)await afterLogin(u);});
  const other=btn("Inicia sesión de otra forma",()=>loginMethods(),"screen-outline");
  if(ctx.hosted)actions.append(google,other);actions.append(btn("Continuar como invitado",()=>{ctx.visit();close();},"screen-outline"));
  const foot=make("div","policy-links");foot.append(btn("Condiciones de uso",()=>legal("usage"),"link-button"),btn("Privacidad",privacy,"link-button"));actions.append(foot);body.append(actions);
  show("welcome","",body,()=>{ctx.visit();close();});
 }
 async function afterLogin(u){
  user=u;ctx.visit();ctx.changeScope(u.uid);let seen=false;try{seen=localStorage.getItem("nexus-profile-seen:"+u.uid);}catch{}
  if(!seen)profile(true);else account();
 }
 function loginMethods(){
  const body=make("div","screen-stack auth-methods");const img=make("img","auth-logo");img.src="./nexus-logo.svg";img.alt="";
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
  if(user){if(!confirm("¿Cambiar de cuenta? El historial local de esta cuenta se conservará separado."))return;await cloud.logout();ctx.changeScope(null);user=null;}
  welcome();
 }
 function personalize(){const name=field("Cómo quieres que te llamemos","text",prefs.name);name.maxLength=80;name.onchange=()=>save("name",name.value.trim());show("personalize","Personalizar Nexus AI",card(row("account","Nombre visible","Solo para el saludo del dispositivo"),name,toggle("history","Contexto de conversación","Usar turnos recientes de este chat, dentro de la ventana del modelo.", "context"),toggle("spark","Sugerencias de inicio","Mostrar accesos rápidos en el inicio.","suggestions")));}
 function general(){const size=make("select","screen-input");size.setAttribute("aria-label","Tamaño del texto");for(const [v,t] of [["small","Pequeño"],["normal","Normal"],["large","Grande"]]){const o=make("option","",t);o.value=v;size.append(o);}size.value=prefs.textSize;size.onchange=()=>save("textSize",size.value);show("general","General",card(row("gear","Apariencia","Tema oscuro con degradados Nexus"),row("gear","Tamaño del texto","Ajusta la lectura del chat"),size,toggle("spark","Animaciones suaves","Desactívalas para simplificar el movimiento.","motion"),row("info","Idioma","Español")));}
 function usage(){const h=ctx.getHistory();show("usage","Uso y límites",card(row("chart","Procesamiento","En este dispositivo, mediante CPU"),row("spark","Modelo actual","Nexus AI experimental 0.1 · 203.968 parámetros"),row("history","Historial local",h.chats.length+" / 35 conversaciones"),row("info","Ventana de contexto","96 tokens; los mensajes extensos pueden superar el límite."),row("disk","Copia privada","Máximo 650 KB por cuenta")));}
 function notifications(first=false){
  const body=make("div","screen-stack"),p=txt(typeof Notification==="undefined"?"Las notificaciones no están disponibles en este navegador.":"Te avisaremos al terminar una respuesta mientras la aplicación sigue abierta en segundo plano.");const symbol=make("div","notification-symbol");symbol.append(ico("bell"));body.append(symbol,make("h3","auth-heading","Deja que Nexus AI te avise cuando termine"),p);
  const allow=btn("Permitir",async()=>{if(typeof Notification==="undefined")return;try{const perm=await Notification.requestPermission();save("notifications",perm==="granted");p.textContent=perm==="granted"?"Notificaciones permitidas.":"Permiso no concedido.";if(first)close();}catch{p.textContent="No fue posible pedir el permiso."}}, "screen-primary");
  body.append(allow,btn("No permitir",()=>{save("notifications",false);if(first)close();else notifications();},"screen-outline"),txt("Preferencia actual: "+(prefs.notifications?"Activada":"Desactivada")));show("notifications","Notificaciones",body,first?close:settings);
 }
 function voice(){const v=make("input","screen-range");v.type="range";v.min=".75";v.max="1.35";v.step=".05";v.value=prefs.voiceRate;v.setAttribute("aria-label","Velocidad de lectura");v.oninput=()=>save("voiceRate",Number(v.value));show("voice","Voz",card(row("voice","Voz local en español",ctx.voiceAvailable()?"Disponible":"No disponible en este dispositivo"),row("voice","Velocidad de lectura","Ajusta la narración"),v,row("voice","Leer respuestas en voz alta","Activar o desactivar desde el botón de voz",()=>{close();ctx.toggleVoice();})));}
 async function security(){const body=make("div","screen-stack"),p=txt("Tus métodos de acceso.");body.append(p);show("security","Seguridad e inicio de sesión",body);try{await getCloud();if(!user){body.append(btn("Iniciar sesión",welcome,"screen-primary"));return;}const linked=new Set(user.providerData.map(x=>x.providerId));for(const [m,l] of [["google","Google"],["github","GitHub"],["facebook","Facebook"]]){const on=linked.has(m+".com");body.append(card(row("lock",l,on?"Vinculado":"No vinculado",on?undefined:async()=>{try{await cloud.linkProvider(m);security();}catch(e){p.textContent=e.message;}})));}if(user.email&&!user.emailVerified)body.append(btn("Enviar verificación de correo",async()=>{try{await cloud.resendVerification();p.textContent="Revisa tu correo.";}catch(e){p.textContent=e.message;}}));body.append(card(row("phone","Teléfono",user.phoneNumber||"SMS no disponibles en Spark"),row("shield","Contraseña","Restablece el acceso desde tu correo",()=>{if(user.email&&confirm("¿Enviar un enlace de recuperación a tu correo?"))cloud.resetPassword(user.email).then(()=>p.textContent="Revisa tu correo.").catch(e=>p.textContent=e.message);}),row("exit","Cambiar de cuenta","",switchAccount)));}catch(e){p.textContent=e.message;}}
 function tools(){show("tools","Código y herramientas",card(row("code","Calculadora","Cálculos locales",()=>{close();ctx.openTools();}),row("disk","Adjuntar texto","Archivos pequeños compatibles",()=>{close();ctx.openTools();}),row("info","Asistente de programación","El modelo actual puede equivocarse y no ejecuta código externo.")));}
 function storage(){const h=ctx.getHistory();show("storage","Almacenamiento",card(row("disk","Historial local",Math.round(new TextEncoder().encode(JSON.stringify(h)).length/1024)+" KB"),row("disk","Modelo descargado","Aproximadamente 1 MB; se conserva para usar sin conexión"),row("history","Administrar historial","",history)));}
 function history(){const body=make("div","screen-stack"),p=txt("Tus conversaciones no se suben automáticamente.");body.append(p,card(row("history","Exportar historial","Descargar JSON",()=>blobDownload(ctx.getHistory())),row("history","Eliminar historial local","Solo esta cuenta o invitado",()=>{if(!ctx.isBusy()&&confirm("¿Eliminar todo el historial local de esta cuenta?")){ctx.clearHistory();p.textContent="Historial local eliminado.";}})));if(ctx.hosted){for(const [label,fn] of [["Guardar copia privada",async()=>{const api=await getCloud();if(!user)throw Error("Primero inicia sesión.");if(confirm("¿Reemplazar la copia privada en Firestore por tu historial actual?")){await api.saveHistory(ctx.getHistory());p.textContent="Copia guardada.";}}],["Restaurar copia privada",async()=>{const api=await getCloud();if(!user)throw Error("Primero inicia sesión.");if(!ctx.isBusy()&&confirm("¿Reemplazar el historial local con la copia de tu cuenta?")){const v=await api.loadHistory();if(v){ctx.restoreHistory(v);p.textContent="Historial restaurado.";}else p.textContent="No hay copia guardada.";}}],["Eliminar copia de la nube",async()=>{const api=await getCloud();if(!user)throw Error("Primero inicia sesión.");if(confirm("¿Eliminar permanentemente la copia de Firestore?")){await api.eraseHistory();p.textContent="Copia eliminada.";}}]]){const b=btn(label,()=>{});b.onclick=doAction(b,p,fn);body.append(b);}}show("history","Historial y datos",body);}
 function privacy(){const body=make("div","screen-stack");body.append(txt("Nexus AI genera respuestas en este dispositivo. Las conversaciones se guardan localmente y solo se copian a Firestore si lo solicitas."),txt("Los proveedores de acceso procesan la identidad y Firebase mantiene la sesión y presencia. Nexus AI no obtiene tu contraseña de Google, GitHub o Facebook."),txt("La copia de nube no tiene cifrado de extremo a extremo. El navegador puede conservar historial local; utiliza un dispositivo privado."),btn("Gestionar historial y datos",history,"screen-primary"));show("privacy","Centro de privacidad",body);}
 function legal(){show("legal","Condiciones de uso",txt("Nexus AI es un modelo experimental gratuito. Sus respuestas pueden ser incorrectas. No introduzcas contraseñas, códigos de verificación ni datos sensibles. Estas son notas de uso del prototipo, no condiciones legales definitivas."),welcome);}
 function about(){show("about","Acerca de Nexus AI",card(row("info","Versión","0.1 experimental, modelo propio"),row("info","Procesamiento","Local en el navegador"),row("shield","Privacidad","",privacy)),settings);}
 const syncUser=async()=>{if(!ctx.hosted)return;try{await getCloud();session.auth.onAuthStateChanged(session.a,u=>{user=u;ctx.changeScope(u?.uid||null);if(u)ctx.visit();});}catch{}};
 setScope(null);
 return {settings,account,welcome,syncUser,setUser:u=>{user=u;},profile};
}
