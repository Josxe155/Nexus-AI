import {calculate} from "./tools.mjs";
const $=id=>document.getElementById(id),form=$("composer"),prompt=$("prompt"),send=$("send"),stop=$("stop"),chat=$("chat"),messages=$("messages"),welcome=$("welcome"),status=$("status");
const STORAGE="nexus-ai-chats-v2",MAX_CHATS=35,MAX_TURNS=80,MAX_CONTEXT_TURNS=12;
const icon=(name)=>{const map={copy:"⧉",edit:"✎",retry:"↻",like:"♡",dislike:"−",share:"⇧"};return map[name]||"·"};
let chats=[],currentId=null,ready=false,busy=false,active=null,requestId=0,worker,editing=null,readVoice=false;
try{const saved=JSON.parse(localStorage.getItem(STORAGE)||"{}");if(Array.isArray(saved.chats)){chats=saved.chats.filter(c=>c&&typeof c.id==="string"&&Array.isArray(c.turns)).slice(0,MAX_CHATS);currentId=chats.some(c=>c.id===saved.currentId)?saved.currentId:null;for(const c of chats)for(const t of c.turns)if(t.status==="pending")t.status="empty";}}catch{}
function current(){return chats.find(c=>c.id===currentId)||null;}
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify({chats:chats.slice(0,MAX_CHATS),currentId}));}catch{}}
function updateStatus(text){status.textContent=text;}
function setBusy(v){busy=v;send.hidden=v||!prompt.value.trim();stop.hidden=!v;$("mic").hidden=v||!!prompt.value.trim();send.disabled=!ready||!prompt.value.trim();document.querySelectorAll("[data-prompt]").forEach(b=>b.disabled=!ready||busy);document.querySelectorAll("[data-id-action]").forEach(b=>b.disabled=busy);}
function scroll(){chat.scrollTop=chat.scrollHeight;}
function resize(){prompt.style.height="auto";prompt.style.height=Math.min(prompt.scrollHeight,140)+"px";setBusy(busy);}
function openMenu(v){$("sidebar").classList.toggle("open",v);$("overlay").hidden=!v;}
function btn(name,label,fn){const b=document.createElement("button");b.type="button";b.className="message-action";b.title=label;b.setAttribute("aria-label",label);b.textContent=icon(name);b.dataset.idAction="1";b.onclick=fn;return b;}
async function copy(text,b){try{await navigator.clipboard.writeText(text);b.textContent="✓";setTimeout(()=>b.textContent="⧉",1200);}catch{b.textContent="!";}}
function renderMarkup(target,text){
 // Render only plain text/limited code fences. Never inject arbitrary HTML.
 const parts=String(text||"").split(/(```[\s\S]*?```)/g);target.replaceChildren();
 for(const part of parts){if(!part)continue;if(part.startsWith("```")&&part.endsWith("```")){const pre=document.createElement("pre");const code=document.createElement("code");code.textContent=part.slice(3,-3).replace(/^\w+\n/,"");pre.append(code);target.append(pre);}else{const span=document.createElement("span");span.textContent=part;target.append(span);}}
}
function addMessage(role,text,turn,index,streaming=false){
 const el=document.createElement("article");el.className="message "+role;
 if(role==="assistant"){const img=document.createElement("img");img.src="./nexus-logo.svg";img.alt="Nexus AI";el.append(img);}
 const body=document.createElement("div");body.className="content";
 const bubble=document.createElement("div");bubble.className="bubble";renderMarkup(bubble,text);if(role==="assistant"&&turn.tool){const badge=document.createElement("small");badge.className="tool-label";badge.textContent=turn.tool;body.append(badge);}body.append(bubble);el.append(body);messages.append(el);
 const actions=document.createElement("div");actions.className="actions";body.append(actions);
 if(!streaming)actionsFor(actions,role,text,turn,index);
 return {body,bubble,actions};
}
function actionsFor(el,role,text,turn,i){
 el.replaceChildren();const c=btn("copy","Copiar",()=>copy(text,c));el.append(c);
 if(role==="user")el.append(btn("edit","Editar mensaje",()=>startEdit(i)));
 else{
  el.append(btn("retry","Regenerar respuesta",()=>regenerate(i)));
  const like=btn("like","Me gusta",()=>{turn.feedback=turn.feedback==="like"?null:"like";persist();render(false);});
  const dislike=btn("dislike","No me gusta",()=>{turn.feedback=turn.feedback==="dislike"?null:"dislike";persist();render(false);});
  like.classList.toggle("chosen",turn.feedback==="like");dislike.classList.toggle("chosen",turn.feedback==="dislike");el.append(like,dislike);
 }
}
function render(toBottom=true){
 const c=current();messages.replaceChildren();welcome.hidden=!!c?.turns.length;
 if(c)for(let i=0;i<c.turns.length;i++){const turn=c.turns[i];addMessage("user",turn.user,turn,i);if(turn.assistant||turn.status==="empty"||turn.status==="stopped")addMessage("assistant",turn.assistant||(turn.status==="stopped"?"Respuesta detenida.":"Sin respuesta."),turn,i);}
 renderList();setBusy(busy);if(toBottom)scroll();
}
function renderList(){
 const search=$("search-chats").value.trim().toLocaleLowerCase(),list=$("chat-list");list.replaceChildren();
 for(const c of chats.filter(x=>!search||String(x.title).toLocaleLowerCase().includes(search)||x.turns.some(t=>t.user.toLocaleLowerCase().includes(search)||String(t.assistant||"").toLocaleLowerCase().includes(search)))){
  const row=document.createElement("button");row.type="button";row.className="chat-row"+(c.id===currentId?" selected":"");row.textContent=c.title||"Nuevo chat";row.onclick=()=>{if(busy)return;currentId=c.id;persist();closeEdit();render();openMenu(false);};list.append(row);
 }
 if(!list.children.length){const p=document.createElement("p");p.className="empty-history";p.textContent=search?"Sin resultados":"Tus conversaciones aparecerán aquí.";list.append(p);}
}
function ensureChat(question){
 let c=current();if(!c){c={id:crypto.randomUUID?.()||String(Date.now()),title:question.trim().slice(0,42),turns:[],created:Date.now()};chats.unshift(c);chats=chats.slice(0,MAX_CHATS);currentId=c.id;}
 return c;
}
function stopActive(){if(busy&&worker)worker.postMessage({type:"stop"});}
function newChat(){if(busy){const c=current(),t=c?.turns[active?.index];if(t&&t.status==="pending")t.status="stopped";worker.terminate();ready=false;active=null;init();}currentId=null;closeEdit();prompt.value="";resize();persist();setBusy(false);render();openMenu(false);}
function init(){
 worker=new Worker("./worker.mjs",{type:"module"});
 worker.onmessage=({data})=>{
  if(data.type==="ready"){ready=true;updateStatus("Listo");setBusy(false);return;}
  if(data.type==="error"){ready=false;updateStatus("No fue posible cargar el modelo");setBusy(false);return;}
  if(!active||data.id!==active.id)return;
  if(data.type==="token"){renderMarkup(active.bubble,data.value);scroll();}
  if(data.type==="done"){
   const c=chats.find(x=>x.id===active.chatId),t=c?.turns[active.index];
   if(t){t.assistant=data.answer||"";t.status=data.answer?"done":data.stopped?"stopped":"empty";if(data.error)t.status="empty";persist();if(t.assistant)speak(t.assistant);}
   active=null;setBusy(false);render();
  }
 };
 worker.onerror=()=>{ready=false;active=null;updateStatus("No fue posible cargar el modelo");setBusy(false);render();};
}
function generate(index,sample=false){
 const c=current(),t=c?.turns[index];if(!c||!t||!ready||busy)return;
 const local=calculate(t.user);if(local){t.assistant=local.answer;t.tool=local.tool;t.status="done";persist();render();speak(local.answer);return;}delete t.tool;
 const prior=c.turns.slice(Math.max(0,index-MAX_CONTEXT_TURNS),index).filter(t=>t.assistant).flatMap(t=>[{role:"user",content:t.user},{role:"assistant",content:t.assistant}]);
 t.assistant="";t.status="pending";persist();render();const {bubble}=addMessage("assistant","…",t,index,true);active={bubble,id:++requestId,chatId:c.id,index};setBusy(true);scroll();worker.postMessage({type:"ask",id:active.id,message:t.user,history:prior,sample});
}
function ask(value){
 const text=value.trim();if(!text||!ready||busy)return;
 const c=ensureChat(text);if(c.turns.length>=MAX_TURNS)c.turns.shift();c.turns.push({user:text,assistant:"",status:"pending"});prompt.value="";resize();generate(c.turns.length-1);
}
function branchAt(index){let c=current();if(!c)return null;if(index<c.turns.length-1){const copy={id:crypto.randomUUID?.()||String(Date.now()),title:c.title+" (rama)",turns:structuredClone(c.turns.slice(0,index+1)),created:Date.now()};chats.unshift(copy);chats=chats.slice(0,MAX_CHATS);currentId=copy.id;c=copy;}return c;}
function regenerate(index){if(!ready||busy)return;const c=branchAt(index);if(!c?.turns[index])return;c.turns[index].feedback=null;generate(index,true);}
function startEdit(index){if(busy)return;const c=current();if(!c?.turns[index])return;editing=index;$("edit-input").value=c.turns[index].user;$("editor").hidden=false;$("composer").hidden=true;$("edit-input").focus();}
function closeEdit(){editing=null;$("editor").hidden=true;$("composer").hidden=false;}
$("edit-cancel").onclick=closeEdit;
$("edit-save").onclick=()=>{const value=$("edit-input").value.trim(),i=editing;if(!value||i===null||!current()||busy||!ready)return;const c=branchAt(i);c.turns[i].user=value;c.turns[i].feedback=null;closeEdit();generate(i);};
function dialog(title,content,confirmText,fn){$("dialog-cancel").hidden=false;$("dialog-title").textContent=title;const area=$("dialog-content");area.replaceChildren(content);$("dialog-confirm").textContent=confirmText;$("dialog-confirm").onclick=()=>{if(fn()!==false)$("dialog").close();};$("dialog").showModal();}
$("dialog-cancel").onclick=()=>$("dialog").close();
function rename(){const c=current();if(!c)return;const input=document.createElement("input");input.value=c.title;input.maxLength=72;input.setAttribute("aria-label","Nombre de la conversación");dialog("Cambiar nombre",input,"Guardar",()=>{const v=input.value.trim();if(!v)return false;c.title=v;persist();renderList();});}
function remove(){const c=current();if(!c)return;const text=document.createElement("p");text.textContent="¿Eliminar esta conversación del dispositivo?";dialog("Eliminar conversación",text,"Eliminar",()=>{chats=chats.filter(x=>x.id!==c.id);currentId=null;persist();render();});}
function download(){const c=current();if(!c)return;const text=c.title+"\n\n"+c.turns.map(t=>"Tú: "+t.user+"\nNexus AI: "+(t.assistant||"")).join("\n\n");const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Nexus-AI-chat.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$("about").onclick=()=>{const box=document.createElement("div");const p=document.createElement("p");p.textContent="Nexus AI 0.1 experimental. Modelo propio que se ejecuta en este dispositivo. Sus conocimientos todavía son limitados. El historial se guarda en este navegador.";box.append(p);const b=document.createElement("button");b.textContent="Borrar todo el historial";b.className="danger";b.onclick=()=>{if(busy)return;$("dialog").close();const p=document.createElement("p");p.textContent="Se eliminarán todas las conversaciones guardadas en este dispositivo.";dialog("Borrar historial",p,"Eliminar",()=>{chats=[];currentId=null;persist();render();});};box.append(b);dialog("Acerca de Nexus AI",box,"Cerrar",()=>true);};
$("model-info").onclick=()=>$("about").click();
$("chat-menu").onclick=()=>{$("chat-actions").hidden=!$("chat-actions").hidden;};
$("chat-actions").querySelectorAll("button").forEach(b=>b.onclick=()=>{$("chat-actions").hidden=true;if(busy)return;({rename,export:download,delete:remove})[b.dataset.action]();});
document.addEventListener("click",e=>{if(!e.target.closest("#chat-actions,#chat-menu"))$("chat-actions").hidden=true;});
$("open-menu").onclick=()=>openMenu(!$("sidebar").classList.contains("open"));
$("close-menu").onclick=() =>openMenu(false);$("overlay").onclick=()=>openMenu(false);
$("search-chats").oninput=renderList;
$("new").onclick=newChat;$("new-side").onclick=newChat;
form.addEventListener("submit",e=>{e.preventDefault();ask(prompt.value);});prompt.addEventListener("input",resize);prompt.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask(prompt.value);}});
document.querySelectorAll("[data-prompt]").forEach(b=>b.onclick=()=>ask(b.dataset.prompt));stop.onclick=stopActive;

function sayNotice(title,text){const p=document.createElement("p");p.textContent=text;dialog(title,p,"Cerrar",()=>true);}
function localVoice(){return window.speechSynthesis?.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith("es"))||null;}
function speak(text){if(!readVoice||!localVoice()||!window.SpeechSynthesisUtterance)return;const u=new SpeechSynthesisUtterance(text);u.voice=localVoice();u.lang=u.voice.lang;window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}
$("voice").onclick=()=>{if(readVoice){readVoice=false;window.speechSynthesis?.cancel();$("voice").setAttribute("aria-pressed","false");return;}if(!localVoice()){sayNotice("Lectura en voz alta","Este dispositivo no tiene una voz local en español disponible.");return;}readVoice=true;$("voice").setAttribute("aria-pressed","true");const last=current()?.turns.at(-1)?.assistant;if(last)speak(last);};
$("mic").onclick=async()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R||typeof R.available!=="function"){sayNotice("Dictado","El reconocimiento de voz local no está disponible en este navegador.");return;}try{if(await R.available({langs:["es-ES"],processLocally:true})!=="available"){sayNotice("Dictado","La voz local en español aún no está disponible en este dispositivo.");return;}const r=new R();r.lang="es-ES";r.processLocally=true;r.onresult=e=>{prompt.value=(prompt.value+" "+e.results[0][0].transcript).trim();resize();};r.onerror=()=>sayNotice("Dictado","No fue posible escuchar el mensaje.");r.start();}catch{sayNotice("Dictado","No fue posible iniciar el reconocimiento local.");}};
function showTools(){
 const box=document.createElement("div");box.className="tool-list";const calc=document.createElement("button");calc.textContent="Calculadora";calc.onclick=()=>{$("dialog").close();const input=document.createElement("input");input.placeholder="Ej.: (12 + 8) / 2";input.setAttribute("aria-label","Operación matemática");dialog("Calculadora",input,"Calcular",()=>{if(!calculate(input.value))return false;ask(input.value);return true;});};const attach=document.createElement("button");attach.textContent="Adjuntar texto";attach.onclick=()=>{$("dialog").close();$("text-file").click();};box.append(calc,attach);dialog("Herramientas",box,"Cerrar",()=>true);openMenu(false);
}
$("text-file").onchange=async()=>{const file=$("text-file").files[0];$("text-file").value="";if(!file)return;if(file.size>400){sayNotice("Adjuntar texto","Por ahora el modelo admite archivos de texto muy pequeños, de hasta 400 bytes.");return;}try{const text=await file.text();prompt.value=(prompt.value+" "+text).trim();resize();prompt.focus();}catch{sayNotice("Adjuntar texto","No se pudo leer el archivo.");}};
$("plus").onclick=showTools;$("nav-tools").onclick=showTools;$("side-tools").onclick=showTools;
$("nav-home").onclick=newChat;$("side-home").onclick=newChat;
$("nav-chats").onclick=()=>openMenu(true);$("side-chats").onclick=()=>{$("search-wrap").hidden=false;$("search-chats").focus();};
$("search-toggle").onclick=()=>{$("search-wrap").hidden=!$("search-wrap").hidden;if(!$("search-wrap").hidden)$("search-chats").focus();else{$("search-chats").value="";renderList();}};
$("nav-more").onclick=()=>$("about").click();$("side-more").onclick=()=>$("about").click();
// Optional cloud tools, activated only on Firebase Hosting, never on HF.
if(/\.(web\.app|firebaseapp\.com)$/.test(location.hostname)){
 $("account").hidden=false;
 $("account").onclick=async()=>{
  openMenu(false);if(busy){sayNotice("Cuenta","Espera a que termine la respuesta antes de administrar el historial.");return;}
  const box=document.createElement("div"),info=document.createElement("p");
  box.className="tool-list account-form";info.textContent="Conectando con tu cuenta…";box.append(info);
  dialog("Cuenta Nexus",box,"Cerrar",()=>true);$("dialog-cancel").hidden=true;
  try{
   const api=await import("./cloud.mjs?v=10"),c=await api.connect();
   const user=c.a.currentUser;
   info.textContent=user?("Sesión: "+(user.displayName||user.email||"Google")):"Inicia sesión con Google. Tus chats no se subirán automáticamente.";
   const action=(label,fn)=>{const b=document.createElement("button");b.textContent=label;if(label.startsWith("Continuar con "))b.classList.add("provider-button");if(label==="Iniciar sesión")b.classList.add("account-primary");b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){info.textContent=e.code==="auth/account-exists-with-different-credential"?"Ya existe una cuenta con ese correo. Inicia sesión con el proveedor original y vincula el nuevo desde tu cuenta.":e.message;}finally{b.disabled=false;}};box.append(b);};
   if(!user){
    info.textContent="Accede a tu cuenta de Nexus AI. El historial se guarda en tu dispositivo hasta que decidas sincronizarlo.";
    const reconnect=async()=>{$("dialog").close();$("account").click();};
    action("Continuar con Google",async()=>{await api.login("google");await reconnect();});
    action("Continuar con GitHub",async()=>{await api.login("github");await reconnect();});
    action("Continuar con Facebook",async()=>{await api.login("facebook");await reconnect();});
    const divider=document.createElement("p");divider.className="auth-divider";divider.textContent="o utiliza tu correo";box.append(divider);
    const email=document.createElement("input");email.type="email";email.autocomplete="email";email.placeholder="Correo electrónico";email.setAttribute("aria-label","Correo electrónico");email.required=true;
    const pass=document.createElement("input");pass.type="password";pass.autocomplete="current-password";pass.placeholder="Contraseña";pass.setAttribute("aria-label","Contraseña");pass.required=true;pass.minLength=6;
    box.append(email,pass);
    const values=()=>{if(!email.reportValidity()||!pass.reportValidity())throw Error("Completa el correo y la contraseña.");return [email.value.trim(),pass.value];};
    action("Iniciar sesión",async()=>{try{await api.emailLogin(...values());await reconnect();}catch(e){if(e.code)throw Error("No se pudo iniciar sesión. Comprueba tus datos.");throw e;}finally{pass.value="";}});
    action("Crear cuenta",async()=>{if(!window.confirm("¿Crear una cuenta Nexus AI con este correo?"))return;try{await api.emailLogin(...values(),true);await reconnect();}finally{pass.value="";}});
    action("Restablecer contraseña",async()=>{if(!email.reportValidity())return;try{await api.resetPassword(email.value.trim());}catch(e){if(e.code!=="auth/user-not-found")throw e;}info.textContent="Si existe una cuenta con este correo, recibirás las instrucciones de recuperación.";});
    const phone=document.createElement("p");phone.className="auth-unavailable";phone.textContent="Teléfono: los SMS requieren un plan con facturación. No disponible en el plan gratuito.";box.append(phone);
    return;
   }
   if(user.email&&!user.emailVerified){action("Enviar verificación de correo",async()=>{await api.resendVerification();info.textContent="Revisa tu correo para verificar tu cuenta.";});}
   const linked=new Set(user.providerData.map(p=>p.providerId));
   if(!linked.has("google.com"))action("Vincular Google",async()=>{await api.linkProvider("google");$("dialog").close();$("account").click();});
   if(!linked.has("github.com"))action("Vincular GitHub",async()=>{await api.linkProvider("github");$("dialog").close();$("account").click();});
   if(!linked.has("facebook.com"))action("Vincular Facebook",async()=>{await api.linkProvider("facebook");$("dialog").close();$("account").click();});
   action("Guardar copia privada en Firestore",async()=>{if(!window.confirm("¿Guardar el historial de este navegador en tu cuenta de Google? Se reemplazará la copia anterior."))return;await api.saveHistory({chats,currentId});info.textContent="Copia privada guardada.";});
   action("Restaurar historial de la cuenta",async()=>{if(!window.confirm("¿Reemplazar el historial local por el guardado en tu cuenta?"))return;const value=await api.loadHistory();if(!value){info.textContent="Todavía no hay una copia guardada.";return;}chats=value.chats;currentId=value.currentId;persist();render();info.textContent="Historial restaurado.";});
   action("Eliminar copia de la nube",async()=>{if(!window.confirm("¿Eliminar permanentemente el historial guardado en Firestore? La copia local se conserva."))return;await api.eraseHistory();info.textContent="Copia de la nube eliminada.";});
   action("Cerrar sesión",async()=>{await api.logout();$("dialog").close();});
  }catch(e){info.textContent="No se pudo conectar: "+e.message;}
 };
}
render();setBusy(false);init();if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
