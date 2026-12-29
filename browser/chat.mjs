import {UNIFIED,automaticDownload,cachedModel} from "./unified-config.mjs";
import {setupDot} from "./dot.mjs?v=19";
import {setupSettings,preferences,setScope,notifyComplete,recordDictation,applyDictionary,reduceSensitive} from "./settings.mjs?v=22";
import {calculate} from "./tools.mjs";
import {summarizeText} from "./creative.mjs?v=19";
import {makeIcon,refreshStaticIcons,decorateMoreIcons} from "./icons.mjs?v=19";
const $=id=>document.getElementById(id),form=$("composer"),prompt=$("prompt"),send=$("send"),stop=$("stop"),chat=$("chat"),messages=$("messages"),welcome=$("welcome"),status=$("status");
const STORAGE="nexus-ai-chats-v2",MAX_CHATS=35,MAX_TURNS=80,MAX_CONTEXT_TURNS=12;
const icon=(name)=>{const map={copy:"⧉",edit:"✎",retry:"↻",like:"♡",dislike:"−",share:"⇧",canvas:"▤",speak:"♬"};return map[name]||"·"};
let storageKey=STORAGE;
let chats=[],currentId=null,ready=false,busy=false,active=null,requestId=0,worker,editing=null,readVoice=false,loading=false,installEpoch=0;
try{const saved=JSON.parse(localStorage.getItem(storageKey)||"{}");if(Array.isArray(saved.chats)){chats=saved.chats.filter(c=>c&&typeof c.id==="string"&&Array.isArray(c.turns)).slice(0,MAX_CHATS);currentId=chats.some(c=>c.id===saved.currentId&&!c.archived)?saved.currentId:null;for(const c of chats)for(const t of c.turns)if(t.status==="pending")t.status="empty";}}catch{}
function current(){return chats.find(c=>c.id===currentId)||null;}
function persist(localOnly=false){try{localStorage.setItem(storageKey,JSON.stringify({chats:chats.slice(0,MAX_CHATS),currentId}));}catch{}if(!localOnly)ui.sync.changed();}
function updateStatus(text){status.textContent=text;}
function setBusy(v){busy=v;document.documentElement.dataset.generating=String(v);send.hidden=v||!prompt.value.trim();stop.hidden=!v;$("mic").hidden=v||!!prompt.value.trim();send.disabled=!ready||!prompt.value.trim();document.querySelectorAll("[data-prompt]").forEach(b=>b.disabled=!ready||busy);document.querySelectorAll("[data-id-action]").forEach(b=>b.disabled=busy);}
function scroll(){chat.scrollTop=chat.scrollHeight;}
function resize(){prompt.style.height="auto";prompt.style.height=Math.min(prompt.scrollHeight,140)+"px";setBusy(busy);}
function openMenu(v){$("sidebar").classList.toggle("open",v);$("overlay").hidden=!v;}
function btn(name,label,fn){const b=document.createElement("button");b.type="button";b.className="message-action";b.title=label;b.setAttribute("aria-label",label);b.append(makeIcon(name));b.dataset.idAction="1";b.onclick=fn;return b;}
async function copy(text,b){try{await navigator.clipboard.writeText(text);b.replaceChildren(makeIcon("check"));setTimeout(()=>b.replaceChildren(makeIcon("copy")),1200);}catch{b.replaceChildren(makeIcon("error"));}}
function renderMarkup(target,text){
 // Render inert text, inline formatting and code blocks, never raw HTML.
 const parts=String(text||"").split(/(```[\s\S]*?```)/g);target.replaceChildren();
 for(const part of parts){
  if(!part)continue;
  if(part.startsWith("```")&&part.endsWith("```")){
   const raw=part.slice(3,-3), match=raw.match(/^([a-zA-Z][a-zA-Z0-9+.#_-]{0,20})?\n/),language=match?.[1]||"Código",value=match?raw.slice(match[0].length):raw;
   const panel=document.createElement("div");panel.className="message-code";const head=document.createElement("div");head.className="message-code-head";
   const label=document.createElement("span");label.textContent=language;const copyCode=btn("copy","Copiar código",()=>copy(value,copyCode));head.append(label,copyCode);
   const pre=document.createElement("pre"),code=document.createElement("code");code.textContent=value;pre.append(code);panel.append(head,pre);target.append(panel);
  }else{
   const span=document.createElement("span");
   for(const chunk of part.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)){
    if(!chunk)continue;
    if(chunk.startsWith("**")&&chunk.endsWith("**")&&chunk.length>4){const bold=document.createElement("strong");bold.textContent=chunk.slice(2,-2);span.append(bold);}
    else if(chunk.startsWith("`")&&chunk.endsWith("`")&&chunk.length>2){const code=document.createElement("code");code.className="inline-code";code.textContent=chunk.slice(1,-1);span.append(code);}
    else span.append(document.createTextNode(chunk));
   }
   target.append(span);
  }
 }
}
function startTyping(bubble){
 const started=performance.now();let text="",frame=0,stopped=false;
 const label=document.createElement("div");label.className="generation-label";label.setAttribute("aria-live","off");label.textContent="Preparando respuesta";
 const dots=document.createElement("span");dots.className="typing-dots";dots.setAttribute("aria-hidden","true");for(let i=0;i<3;i++)dots.append(document.createElement("i"));
 bubble.replaceChildren(dots);bubble.classList.add("streaming-response");bubble.after(label);bubble.closest("article")?.setAttribute("aria-busy","true");
 const clock=()=>{const sec=Math.floor((performance.now()-started)/1000);label.textContent=(stopped?"Deteniendo":text?"Escribiendo":"Preparando respuesta")+(sec>0?" · "+sec+" s":"");};
 const interval=setInterval(clock,250);
 function flush(){frame=0;if(!text)return;renderMarkup(bubble,text);bubble.classList.add("has-token");clock();scroll();}
 return {update(value){text=String(value||"");if(!frame)frame=requestAnimationFrame(flush);},stopping(){stopped=true;clock();},dispose(){clearInterval(interval);if(frame)cancelAnimationFrame(frame);label.remove();bubble.classList.remove("streaming-response","has-token");bubble.closest("article")?.removeAttribute("aria-busy");},get elapsed(){return Math.max(0,Math.round(performance.now()-started));}};
}
function addMessage(role,text,turn,index,streaming=false){
 const el=document.createElement("article");el.className="message "+role;
 if(role==="assistant"){const img=document.createElement("img");img.src="./nexus-logo.svg?v=19";img.alt="Nexus AI";el.append(img);}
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
  like.classList.toggle("chosen",turn.feedback==="like");dislike.classList.toggle("chosen",turn.feedback==="dislike");el.append(like,dislike,btn("speak","Leer respuesta en voz alta",()=>{if(!localVoice()){sayNotice("Lectura en voz alta","Este dispositivo no tiene una voz local compatible.");return;}const u=new SpeechSynthesisUtterance(text);u.voice=localVoice();u.lang=u.voice.lang;u.rate=preferences().voiceRate;window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}),btn("canvas","Abrir respuesta en Canvas",()=>ui.canvas(text)));
  if(navigator.share)el.append(btn("share","Compartir respuesta",()=>{void navigator.share({text}).catch(()=>{});}));
 }
}
function render(toBottom=true){
 const c=current();messages.replaceChildren();welcome.hidden=!!c?.turns.length;
 if(c)for(let i=0;i<c.turns.length;i++){const turn=c.turns[i];addMessage("user",turn.user,turn,i);if(turn.assistant||turn.status==="empty"||turn.status==="stopped")addMessage("assistant",turn.assistant||(turn.status==="stopped"?"Respuesta detenida.":"Sin respuesta."),turn,i);}
 renderList();setBusy(busy);if(toBottom)scroll();
}
function renderList(){
 const search=$("search-chats").value.trim().toLocaleLowerCase(),list=$("chat-list");list.replaceChildren();
 for(const c of chats.filter(x=>!x.archived).filter(x=>!search||String(x.title).toLocaleLowerCase().includes(search)||x.turns.some(t=>t.user.toLocaleLowerCase().includes(search)||String(t.assistant||"").toLocaleLowerCase().includes(search)))){
  const row=document.createElement("button");row.type="button";row.className="chat-row"+(c.id===currentId?" selected":"");row.textContent=c.title||"Nuevo chat";row.onclick=()=>{if(busy)return;currentId=c.id;persist();closeEdit();render();openMenu(false);};list.append(row);
 }
 if(!list.children.length){const p=document.createElement("p");p.className="empty-history";p.textContent=search?"Sin resultados":"Tus conversaciones aparecerán aquí.";list.append(p);}
}
function ensureChat(question){
 let c=current();if(!c||c.archived){c={id:crypto.randomUUID?.()||String(Date.now()),title:question.trim().slice(0,42),turns:[],created:Date.now()};chats.unshift(c);chats=chats.slice(0,MAX_CHATS);currentId=c.id;}
 return c;
}
function stopActive(){if(!busy)return;active?.typing?.stopping();if(active?.external)active.external.abort();else if(worker)worker.postMessage({type:"stop"});}
function clearActive(){active?.external?.abort();active?.typing?.dispose();active=null;}
function newChat(){if(busy){const c=current(),t=c?.turns[active?.index];if(t&&t.status==="pending")t.status="stopped";worker?.terminate();worker=null;ready=false;loading=false;clearActive();init();}currentId=null;closeEdit();prompt.value="";resize();persist();setBusy(false);render();openMenu(false);}
const consentKey="nexus-unified-install-v1",failedKey="nexus-unified-load-failed-v1";
function paintInstall(mode,caption,percent){
 const box=$("model-install"),bar=$("model-progress");box.hidden=mode==="ready";$("model-install-text").textContent=caption;bar.hidden=mode!=="loading";bar.value=Number.isFinite(percent)?percent:0;
 $("model-install-start").hidden=mode==="loading"||mode==="ready";$("model-install-cancel").hidden=mode!=="loading";updateStatus(mode==="ready"?"Listo":caption);
}
async function autoInit(){
 const epoch=++installEpoch;let consent=false,failed=false;try{consent=localStorage.getItem(consentKey)==="yes";failed=localStorage.getItem(failedKey)==="yes";}catch{}
 const cached=await cachedModel();let freeBytes=0;try{const x=await navigator.storage.estimate();if(Number.isFinite(x.quota))freeBytes=x.quota-(x.usage||0);}catch{}
 if(epoch!==installEpoch||loading||ready)return;
 const c=navigator.connection||{},mobile=matchMedia("(pointer: coarse)").matches||/Android|iPhone|iPad/i.test(navigator.userAgent);
 const result=automaticDownload({cached,consent,saveData:!!c.saveData,connection:c.type||"",mobile,memory:navigator.deviceMemory||0,freeBytes});
 if(result.start&&!failed)startModel();else paintInstall("waiting",failed?"La preparación anterior no terminó. Pulsa Preparar Nexus para reintentar.":result.reason==="space"?"Nexus necesita aproximadamente 3,7 GB de espacio libre. Puedes reintentar tras liberar espacio.":result.reason==="data-saver"?"Ahorro de datos activo. La descarga inicial ocupa 3,41 GB.":"Nexus AI se instala en este navegador. Primera descarga: 3,41 GB. Utiliza Wi-Fi.");
}
function startModel(){
 if(ready||loading)return;
 ++installEpoch;loading=true;paintInstall("loading","Descargando Nexus AI · 3,41 GB",0);
 try{localStorage.setItem(consentKey,"yes");localStorage.removeItem(failedKey);}catch{}
 worker?.terminate();
 const w=worker=new Worker("./unified-worker.mjs?v=22",{type:"module"});
 w.onmessage=({data})=>{
  if(worker!==w)return;
  if(data.type==="progress"){const p=Math.max(0,Math.min(100,Math.floor(100*data.loaded/UNIFIED.bytes)));paintInstall("loading",p===100?"Cargando Nexus AI en la memoria…":"Preparando Nexus AI · "+p+" %",p);return;}
  if(data.type==="phase"){paintInstall("loading",data.message,0);return;}
  if(data.type==="ready"){loading=false;ready=true;paintInstall("ready","Listo");setBusy(false);return;}
  if(data.type==="error"){try{localStorage.setItem(failedKey,"yes");}catch{}loading=false;ready=false;paintInstall("error",data.error||"No fue posible cargar Nexus.");setBusy(false);return;}
  if(!active||data.id!==active.id)return;
  if(data.type==="token")active.typing.update(preferences().safeMode&&reduceSensitive(data.value)?"Contenido reducido por tu configuración.":data.value);
  if(data.type==="done"){
   const c=chats.find(x=>x.id===active.chatId),t=c?.turns[active.index];
   if(t){t.assistant=preferences().safeMode&&reduceSensitive(data.answer)?"Contenido reducido por tu configuración.":data.answer||"";t.status=data.answer?"done":data.stopped?"stopped":"empty";if(data.error)t.assistant=/contexto|pregunta supera/i.test(data.error)?"Esta pregunta supera el contexto local. Divídela en mensajes más cortos.":"Nexus no pudo completar la consulta en este dispositivo. Intenta con una pregunta más corta.";persist();ui.receiveVoice(t.assistant||"");if(t.assistant){speak(t.assistant);void notifyComplete();}}
   clearActive();setBusy(false);render();
  }
 };
 w.onerror=()=>{if(worker!==w)return;try{localStorage.setItem(failedKey,"yes");}catch{}loading=false;ready=false;clearActive();ui.receiveVoice("");paintInstall("error","No fue posible preparar Nexus. Reintenta si tu navegador tiene memoria suficiente.");setBusy(false);render();};
 w.postMessage({type:"load"});
}
function init(){void autoInit();}
$("model-install-start").onclick=()=>{startModel();};
$("model-install-cancel").onclick=()=>{if(!loading)return;++installEpoch;worker?.terminate();worker=null;loading=false;ready=false;try{localStorage.removeItem(consentKey);}catch{}paintInstall("waiting","Preparación detenida. Reanuda cuando quieras.");};
async function analyzeImage(file,question){
 if(!ready||busy){sayNotice("Nexus AI","Espera a que Nexus esté listo.");return false;}
 if(file.size>12*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type)){sayNotice("Imagen","Elige PNG, JPEG o WebP de hasta 12 MB.");return false;}
 try{
  const bmp=await createImageBitmap(file);let blob;
  try{const scale=Math.min(1,512/Math.max(bmp.width,bmp.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));const ctx=canvas.getContext("2d",{alpha:false});ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));}finally{bmp.close();}
  if(!blob||busy||!ready)return false;
  const text="[Imagen local] "+question,c=ensureChat(text);if(c.turns.length>=MAX_TURNS)c.turns.shift();c.turns.push({user:text,assistant:"",status:"pending",imageNote:true});generate(c.turns.length-1,false,blob,question);return true;
 }catch{sayNotice("Imagen","No se pudo leer la imagen.");return false;}
}
function routeLocalTool(question,c,index){
 const arithmetic=calculate(question);if(arithmetic)return arithmetic;
 if(/^\s*(?:resume|resumen|resumir|sintetiza)\s*(?:el\s+)?(?:siguiente\s+)?(?:texto|documento|conversaci[oó]n|chat)?\s*[:—-]\s*/i.test(question)){
  const input=question.replace(/^\s*(?:resume|resumen|resumir|sintetiza)\s*(?:el\s+)?(?:siguiente\s+)?(?:texto|documento|conversaci[oó]n|chat)?\s*[:—-]\s*/i,"").trim();
  return input?{answer:formatSummary(input),tool:"Resumen extractivo"}:null;
 }
 if(/^\s*(?:resume|resumen|resumir|sintetiza)\s+(?:(?:esta|este|la|el)\s+)?(?:conversaci[oó]n|chat)\s*[.?!]?\s*$/i.test(question)){
  const input=c.turns.slice(0,index).map(t=>t.user+"\n"+(t.assistant||"")).join("\n");
  return {answer:input?formatSummary(input):"Todavía no hay mensajes anteriores que resumir.",tool:"Resumen extractivo"};
 }
 return null;
}
function formatSummary(text){
 const result=summarizeText(text,{sentences:4});
 if(typeof result==="string")return result;
 if(Array.isArray(result))return result.join("\n");
 return result?.summary || result?.text || "No se encontraron frases suficientes para resumir.";
}
function generate(index,sample=false,image=null,imageQuestion=""){
 const c=current(),t=c?.turns[index];if(!c||!t||!ready||busy)return;
 if(preferences().safeMode&&reduceSensitive(t.user)){t.assistant="Este modo reduce temas sensibles. Puedes reformular tu consulta de forma general.";t.status="done";persist();render();ui.receiveVoice(t.assistant);return;}
 const local=image?null:routeLocalTool(t.user,c,index);if(local){t.assistant=local.answer;t.tool=local.tool;t.status="done";persist();render();ui.receiveVoice(local.answer);speak(local.answer);void notifyComplete();return;}delete t.tool;
 const prior=preferences().context?c.turns.slice(Math.max(0,index-MAX_CONTEXT_TURNS),index).filter(t=>t.assistant).flatMap(t=>[{role:"user",content:t.user},{role:"assistant",content:t.assistant}]):[];
 t.assistant="";t.status="pending";persist();render();const {bubble}=addMessage("assistant","…",t,index,true);active={bubble,typing:startTyping(bubble),id:++requestId,chatId:c.id,index};setBusy(true);scroll();if((t.imageNote||t.user.startsWith("[Imagen local] "))&&!image){t.assistant="Adjunta de nuevo la imagen para analizarla. Por privacidad, no se guarda en el historial.";t.status="empty";persist();clearActive();setBusy(false);render();return;}
 worker.postMessage({type:"ask",id:active.id,message:image?imageQuestion:t.user,history:prior,sample,...(image?{image}:{})});
}
function ask(value){
 const text=value.trim();if(!text||!ready||busy)return false;if(preferences().haptic)try{navigator.vibrate?.(12);}catch{}
 const c=ensureChat(text);if(c.turns.length>=MAX_TURNS)c.turns.shift();c.turns.push({user:text,assistant:"",status:"pending"});prompt.value="";resize();generate(c.turns.length-1);return true;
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
function archiveCurrent(){const c=current();if(!c||busy)return;c.archived=true;currentId=null;persist();render();}
function remove(){const c=current();if(!c)return;const text=document.createElement("p");text.textContent="¿Eliminar esta conversación del dispositivo?";dialog("Eliminar conversación",text,"Eliminar",()=>{chats=chats.filter(x=>x.id!==c.id);currentId=null;persist();render();});}
function download(){const c=current();if(!c)return;const text=c.title+"\n\n"+c.turns.map(t=>"Tú: "+t.user+"\nNexus AI: "+(t.assistant||"")).join("\n\n");const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="Nexus-AI-chat.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$("about").onclick=()=>{const box=document.createElement("div");const p=document.createElement("p");p.textContent="Nexus AI 0.1 experimental. Modelo propio que se ejecuta en este dispositivo. Sus conocimientos todavía son limitados. El historial se guarda en este navegador.";box.append(p);const b=document.createElement("button");b.textContent="Borrar todo el historial";b.className="danger";b.onclick=()=>{if(busy)return;$("dialog").close();const p=document.createElement("p");p.textContent="Se eliminarán todas las conversaciones guardadas en este dispositivo.";dialog("Borrar historial",p,"Eliminar",()=>{chats=[];currentId=null;persist();render();});};box.append(b);dialog("Acerca de Nexus AI",box,"Cerrar",()=>true);};
$("model-info").onclick=()=>$("about").click();
$("chat-menu").onclick=()=>{$("chat-actions").hidden=!$("chat-actions").hidden;};
$("chat-actions").querySelectorAll("button").forEach(b=>b.onclick=()=>{$("chat-actions").hidden=true;if(busy)return;({rename,export:download,archive:archiveCurrent,delete:remove})[b.dataset.action]();});
document.addEventListener("click",e=>{if(!e.target.closest("#chat-actions,#chat-menu"))$("chat-actions").hidden=true;});
$("open-menu").onclick=()=>openMenu(!$("sidebar").classList.contains("open"));
$("close-menu").onclick=() =>openMenu(false);$("overlay").onclick=()=>openMenu(false);
$("search-chats").oninput=renderList;
$("new").onclick=newChat;$("new-side").onclick=newChat;
form.addEventListener("submit",e=>{e.preventDefault();ask(prompt.value);});prompt.addEventListener("input",resize);prompt.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask(prompt.value);}});
document.querySelectorAll("[data-prompt]").forEach(b=>b.onclick=()=>ask(b.dataset.prompt));stop.onclick=stopActive;

function sayNotice(title,text){const p=document.createElement("p");p.textContent=text;dialog(title,p,"Cerrar",()=>true);}
function localVoice(){const voices=window.speechSynthesis?.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith("es"))||[];return voices.find(v=>v.voiceURI===preferences().voiceURI)||voices.find(v=>v.lang.toLowerCase()===preferences().voiceLang?.toLowerCase())||voices[0]||null;}
function speak(text){if(ui?.communicationActive?.())return;if(!readVoice||!localVoice()||!window.SpeechSynthesisUtterance)return;const u=new SpeechSynthesisUtterance(text);u.voice=localVoice();u.lang=u.voice.lang;u.rate=preferences().voiceRate;window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}
function toggleReadVoice(){if(readVoice){readVoice=false;window.speechSynthesis?.cancel();return;}if(!localVoice()){sayNotice("Lectura en voz alta","Este dispositivo no tiene una voz local en español disponible.");return;}readVoice=true;const last=current()?.turns.at(-1)?.assistant;if(last)speak(last);};
$("mic").onclick=async()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R||typeof R.available!=="function"){sayNotice("Dictado","El reconocimiento de voz local no está disponible en este navegador.");return;}try{if(await R.available({langs:[preferences().voiceLang||"es-ES"],processLocally:true})!=="available"){sayNotice("Dictado","La voz local en español aún no está disponible en este dispositivo.");return;}const r=new R();r.lang=preferences().voiceLang||"es-ES";r.processLocally=true;r.onresult=e=>{const text=applyDictionary(e.results[0][0].transcript);recordDictation(text);prompt.value=(prompt.value+" "+text).trim();resize();};r.onerror=()=>sayNotice("Dictado","No fue posible escuchar el mensaje.");r.start();}catch{sayNotice("Dictado","No fue posible iniciar el reconocimiento local.");}};
async function voiceTurn(){
 if(!ready||busy){sayNotice("Nexus Live","Espera a que el chat esté disponible.");return;}
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!R||typeof R.available!=="function"||!localVoice()){sayNotice("Nexus Live","Este navegador no tiene reconocimiento de voz y voz local compatibles. Puedes escribir a Nexus AI.");return;}
 try{const lang=preferences().voiceLang||"es-ES";if(await R.available({langs:[lang],processLocally:true})!=="available"){sayNotice("Nexus Live","No está instalado el reconocimiento local para este idioma.");return;}
 const r=new R();r.lang=lang;r.processLocally=true;r.continuous=false;
 r.onresult=e=>{const t=applyDictionary(e.results[0][0].transcript).trim();if(!t)return;recordDictation(t);readVoice=true;ask(t);};
 r.onerror=()=>sayNotice("Nexus Live","No fue posible escuchar el mensaje. Verifica el permiso de micrófono.");r.start();
 }catch{sayNotice("Nexus Live","No fue posible iniciar la voz local.");}
}
function showTools(){
 const box=document.createElement("div");box.className="tool-list";const calc=document.createElement("button");calc.textContent="Calculadora";calc.onclick=()=>{$("dialog").close();const input=document.createElement("input");input.placeholder="Ej.: (12 + 8) / 2";input.setAttribute("aria-label","Operación matemática");dialog("Calculadora",input,"Calcular",()=>{if(!calculate(input.value))return false;ask(input.value);return true;});};const attach=document.createElement("button");attach.textContent="Adjuntar texto";attach.onclick=()=>{$("dialog").close();$("text-file").click();};box.append(calc,attach);
 for(const [label,fn] of [["Resumir texto o chat",()=>ui.summary()],["Abrir Canvas",()=>ui.canvas()],["Crear imágenes",()=>ui.imageStudio()],["Analizar imagen con Nexus",()=>ui.models()],["Programación",()=>ui.codePanel()],["Compartir pantalla / llamada",()=>ui.next()],["Complementos",()=>ui.plugins()]]){
 const b=document.createElement("button");b.textContent=label;b.onclick=()=>{$("dialog").close();fn();};box.append(b);}
 dialog("Herramientas",box,"Cerrar",()=>true);openMenu(false);
}
$("text-file").onchange=async()=>{const file=$("text-file").files[0];$("text-file").value="";if(!file)return;if(file.size>200000){sayNotice("Adjuntar texto","El límite para análisis local de texto es 200 KB.");return;}try{const text=await file.text();if(file.size>400){ui.summary(text);return;}prompt.value=(prompt.value+" "+text).trim();resize();prompt.focus();}catch{sayNotice("Adjuntar texto","No se pudo leer el archivo.");}};
$("plus").onclick=showTools;$("nav-tools").onclick=showTools;$("side-tools").onclick=showTools;
$("nav-home").onclick=newChat;$("side-home").onclick=newChat;
$("nav-chats").onclick=()=>openMenu(true);$("side-chats").onclick=()=>{$("search-wrap").hidden=false;$("search-chats").focus();};
$("search-toggle").onclick=()=>{$("search-wrap").hidden=!$("search-wrap").hidden;if(!$("search-wrap").hidden)$("search-chats").focus();else{$("search-chats").value="";renderList();}};
$("nav-more").onclick=()=>$("about").click();$("side-more").onclick=()=>$("about").click();

// Keep guest and account histories separate; changing accounts never uploads or
// merges a different person's history.
function changeScope(uid){
 const next=uid?STORAGE+":"+uid:STORAGE;
 try{if(uid)localStorage.setItem("nexus-auth-used","1");else localStorage.removeItem("nexus-auth-used");}catch{}
 if(next===storageKey)return;readVoice=false;window.speechSynthesis?.cancel();
 if(busy){const t=current()?.turns[active?.index];if(t?.status==="pending")t.status="stopped";worker?.terminate();worker=null;ready=false;loading=false;clearActive();init();setBusy(false);}
 persist(true);storageKey=next;chats=[];currentId=null;
 try{const saved=JSON.parse(localStorage.getItem(storageKey)||"{}");if(Array.isArray(saved.chats)){chats=saved.chats.filter(c=>c&&typeof c.id==="string"&&Array.isArray(c.turns)).slice(0,MAX_CHATS);currentId=chats.some(c=>c.id===saved.currentId&&!c.archived)?saved.currentId:null;for(const c of chats)for(const t of c.turns)if(t.status==="pending")t.status="empty";}}catch{}
 closeEdit();prompt.value="";resize();setScope(uid);if(preferences().startScreen==="new")currentId=null;render();

}
const hosted=/\.(web\.app|firebaseapp\.com)$/.test(location.hostname);
const ui=setupSettings({hosted,closeMenu:()=>openMenu(false),getHistory:()=>({chats,currentId}),
 changeScope,visit:()=>{try{localStorage.setItem("nexus-visited","1");}catch{}},
 canRestore:()=>!busy&&editing===null&&!prompt.value,
 restoreHistory:(v,remote=false)=>{if(busy)return;chats=v.chats;currentId=chats.some(c=>c.id===v.currentId&&!c.archived)?v.currentId:null;persist(remote);render();},
 archiveAll:()=>{if(busy)return;for(const c of chats)c.archived=true;currentId=null;persist();render();},
 unarchive:id=>{const c=chats.find(x=>x.id===id);if(c){c.archived=false;persist();render();}},
 eraseAccountLocal:uid=>{if(uid)try{localStorage.removeItem(STORAGE+":"+uid);}catch{}},
 clearHistory:()=>{if(busy)return;chats=[];currentId=null;persist();render();},
 installModel:startModel,modelReadiness:()=>status.textContent,analyzeImage,isBusy:()=>busy,voiceAvailable:()=>!!localVoice(),toggleVoice:toggleReadVoice,
 askVoice:t=>{if(!ready||busy||!t.trim())return false;queueMicrotask(()=>{if(!ask(t))ui.receiveVoice("");});return true;},stopGeneration:stopActive,conversationText:()=>current()?.turns.map(t=>"Tú: "+t.user+"\nNexus AI: "+(t.assistant||"")).join("\n\n")||"",openTools:showTools,notice:t=>sayNotice("Nexus AI",t),voiceTurn,newChat,openChat:id=>{if(busy)return;const c=chats.find(x=>x.id===id&&!x.archived);if(c){currentId=c.id;persist();render();}},prepare:text=>{prompt.value=text;resize();prompt.focus();},reminder:t=>{const box=document.createElement("div");box.className="reminder-toast";box.setAttribute("role","status");box.textContent="Recordatorio: "+t;const parent=document.querySelector("dialog[open]")||document.body;parent.append(box);setTimeout(()=>box.remove(),9000);}});
setupDot(ui,prompt);
for(const button of document.querySelectorAll("[data-open]")){const launch={canvas:ui.canvas,summary:ui.summary,codePanel:ui.codePanel,imageStudio:ui.imageStudio}[button.dataset.open];if(launch)button.onclick=()=>launch();}
$("about").onclick=()=>ui.settings();$("model-info").onclick=()=>{if(!busy)ui.models();};
$("nav-more").onclick=()=>ui.more();$("side-more").onclick=()=>ui.more();
$("voice").onclick=()=>ui.next();$("nav-chats").onclick=()=>ui.next();$("side-chats").onclick=()=>ui.next();$("nav-tools").onclick=()=>ui.codePanel();$("side-tools").onclick=()=>ui.codePanel();
for(const [id,fn] of [["side-images",ui.images],["side-space",ui.space],["side-plugins",ui.plugins],["side-projects",ui.projects]]){$(id).onclick=()=>fn();}
$("account").hidden=false;$("account").onclick=()=>{if(!busy)ui.account();};
refreshStaticIcons();decorateMoreIcons();if(preferences().startScreen==="new")currentId=null;render();setBusy(false);init();if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
// The Firebase SDK is the source of truth, even if our convenience flag is
// absent. Wait for its initial state before showing the sign-in screen.
if(hosted)void(async()=>{
 let visited=false,remembered=false;
 try{visited=!!localStorage.getItem("nexus-visited");remembered=!!localStorage.getItem("nexus-auth-used");}catch{}
 if(remembered)document.documentElement.dataset.authRestoring="true";
 const signedIn=await ui.syncUser();
 delete document.documentElement.dataset.authRestoring;
 if(signedIn===false&&!visited&&!chats.length)ui.welcome();
 else if(signedIn===null&&!visited&&!remembered&&!chats.length)ui.welcome();
})();
