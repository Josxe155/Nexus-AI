const $=id=>document.getElementById(id),form=$("composer"),prompt=$("prompt"),send=$("send"),stop=$("stop"),chat=$("chat"),messages=$("messages"),welcome=$("welcome"),status=$("status");
let history=[],ready=false,busy=false,active=null,requestId=0,worker;
function updateStatus(text,mode){status.lastElementChild.textContent=text;status.className="local "+mode;}
function setBusy(value){busy=value;send.hidden=value;stop.hidden=!value;send.disabled=!ready;Array.from(document.querySelectorAll("[data-prompt]")).forEach(b=>b.disabled=!ready||busy);}
function scroll(){chat.scrollTop=chat.scrollHeight;}
function resize(){prompt.style.height="auto";prompt.style.height=Math.min(prompt.scrollHeight,140)+"px";}
function add(role,text){
 const el=document.createElement("div");el.className="message "+role;
 if(role==="assistant"){const img=document.createElement("img");img.src="./nexus-logo.svg";img.alt="Nexus AI";el.append(img);}
 const body=document.createElement("div");body.className=role==="assistant"?"content":"";
 const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=text;body.append(bubble);el.append(body);messages.append(el);return {body,bubble};
}
function init(){
 worker=new Worker("./worker.mjs",{type:"module"});
 worker.onmessage=({data})=>{
  if(data.type==="ready"){ready=true;updateStatus("CPU local","ready");setBusy(false);return;}
  if(data.type==="error"){ready=false;updateStatus("Error de modelo","error");setBusy(false);add("assistant","No se pudo preparar el modelo: "+data.error);welcome.hidden=true;scroll();return;}
  if(!active||data.id!==active.id)return;
  if(data.type==="token"){active.bubble.textContent=data.value;scroll();}
  if(data.type==="done"){
   const value=data.error||data.answer||(data.stopped?"Respuesta detenida.":"El modelo no pudo responder. Prueba otra pregunta.");
   active.bubble.textContent=value;
   if(!data.error&&data.answer)history.push({role:"user",content:active.question},{role:"assistant",content:data.answer});
   const actions=document.createElement("div");actions.className="actions";const copy=document.createElement("button");copy.type="button";copy.textContent="Copiar";copy.onclick=async()=>{try{await navigator.clipboard.writeText(value);copy.textContent="Copiado";setTimeout(()=>copy.textContent="Copiar",1200);}catch{copy.textContent="No se pudo copiar";}};actions.append(copy);active.body.append(actions);active=null;setBusy(false);scroll();
  }
 };
 worker.onerror=()=>{ready=false;updateStatus("Error de modelo","error");setBusy(false);};
}
function ask(value){
 const text=value.trim();if(!text||!ready||busy)return;
 welcome.hidden=true;add("user",text);const {bubble,body}=add("assistant","");bubble.textContent="…";active={bubble,body,id:++requestId,question:text};prompt.value="";resize();setBusy(true);scroll();worker.postMessage({type:"ask",id:active.id,message:text,history});
}
form.addEventListener("submit",e=>{e.preventDefault();ask(prompt.value);});
prompt.addEventListener("input",resize);prompt.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask(prompt.value);}});
document.querySelectorAll("[data-prompt]").forEach(b=>b.onclick=()=>ask(b.dataset.prompt));
stop.onclick=()=>worker.postMessage({type:"stop"});
$("new").onclick=()=>{if(busy){worker.terminate();ready=false;updateStatus("Preparando modelo","");init();}history=[];active=null;messages.replaceChildren();welcome.hidden=false;prompt.value="";resize();setBusy(false);};
setBusy(false);init();
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
