// Public-service shortcuts and optional public GitHub repository lookup.
// User input is transmitted only after explicit click; no tokens, passwords or
// Firebase identity are requested, exposed, stored, or sent to any provider.

const el=(tag,cls,text)=>{
 const n=document.createElement(tag); if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;
};
const button=(text,fn,cls="nexus-integration-button")=>{
 const b=el("button",cls,text);b.type="button";b.addEventListener("click",fn);return b;
};
const link=(text,href)=>{
 const a=el("a","nexus-integration-link",text);
 a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer";
 return a;
};
const field=(label,placeholder)=>{
 const f=el("input","nexus-integration-input");f.type="text";f.placeholder=placeholder;
 f.setAttribute("aria-label",label);f.autocomplete="off";f.spellcheck=false;
 return f;
};
function card(title,desc,...children){
 const box=el("section","nexus-integration-card");
 box.append(el("h3","",title),el("p","nexus-integration-muted",desc),...children);
 return box;
}
function codeBlock(command){
 const box=el("div","nexus-dev-example");
 const code=el("pre");code.append(el("code","",command));
 const copy=button("Copiar",async()=>{
  try{await navigator.clipboard.writeText(command);copy.textContent="Copiado";setTimeout(()=>copy.textContent="Copiar",1200);}
  catch{copy.textContent="Selecciona el texto";}
 });
 box.append(copy,code);return box;
}
/** Public owner/repository only, no URL, path or query parameters accepted. */
export function normalizeRepo(value){
 const s=String(value||"").trim();
 if(!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9_.-]{1,100}$/.test(s))return null;
 const [owner,repo]=s.split("/");
 if(repo==="."||repo==="..")return null;
 return owner+"/"+repo;
}
/**
 * @param {Object} [options] optional fetch implementation for independent tests.
 * @returns {HTMLElement}
 */
export function createIntegrationTools({fetchImpl=globalThis.fetch}={}){
 const root=el("div","nexus-integration-panel");
 root.append(el("p","nexus-integration-muted","Utilidades y accesos directos. Nexus AI no tiene acceso automático a tus cuentas, correos, archivos ni calendarios."));
 const query=field("Consulta de búsqueda","Buscar en Google");query.maxLength=300;
 const googleForm=el("form","nexus-integration-form");
 const search=el("button","nexus-integration-button","Buscar");search.type="submit";
 googleForm.append(query,search);
 googleForm.addEventListener("submit",event=>{
  event.preventDefault();
  if(!query.value.trim())return;
  window.open("https://www.google.com/search?q="+encodeURIComponent(query.value.trim()),"_blank","noopener,noreferrer");
 });
 root.append(card("Búsqueda web","Abre una búsqueda de Google en otra pestaña. Nexus no lee automáticamente los resultados.",googleForm));
 const links=el("div","nexus-integration-links");
 for(const [label,url] of [
  ["Gmail","https://mail.google.com/"],["Google Calendar","https://calendar.google.com/"],
  ["Google Drive","https://drive.google.com/"],["Google Contacts","https://contacts.google.com/"],
  ["Google Docs","https://docs.google.com/"],["Canva","https://www.canva.com/"],
  ["GitHub","https://github.com/"]
 ])links.append(link(label,url));
 root.append(card("Accesos a aplicaciones","Se abren en sus sitios oficiales. Inicia sesión allí si lo necesitas; no es una conexión de datos con Nexus.",links));
 const repo=field("Repositorio público de GitHub","propietario/repositorio");repo.maxLength=140;
 const output=el("div","nexus-integration-result");output.setAttribute("role","status");output.setAttribute("aria-live","polite");
 const repoForm=el("form","nexus-integration-form");
 const lookup=el("button","nexus-integration-button","Consultar");lookup.type="submit";
 repoForm.append(repo,lookup);
 let latest=0;
 repoForm.addEventListener("submit",async event=>{
  event.preventDefault();
  if(lookup.disabled)return;
  const name=normalizeRepo(repo.value),requestId=++latest;
  if(!name){output.textContent="Escribe propietario/repositorio, sin enlaces.";return;}
  output.textContent="Consultando información pública…";lookup.disabled=true;
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
  try{
   const r=await fetchImpl("https://api.github.com/repos/"+name.split("/").map(encodeURIComponent).join("/"),{
    headers:{Accept:"application/vnd.github+json"},credentials:"omit",referrerPolicy:"no-referrer",
    redirect:"error",cache:"no-store",signal:controller.signal
   });
   if(!r.ok)throw Error(r.status===404?"Repositorio público no encontrado.":r.status===403||r.status===429?"GitHub limitó las consultas. Intenta más tarde.":"No se pudo consultar GitHub.");
   const item=await r.json();
   if(item?.private!==false)throw Error("El repositorio no está disponible públicamente.");
   if(requestId!==latest)return;
   output.replaceChildren(el("strong","",String(item.full_name||name).slice(0,200)),
    el("p","",String(item.description||"Sin descripción").slice(0,500)),
    el("small","nexus-integration-muted","★ "+Number(item.stargazers_count||0)+" · "+String(item.language||"Sin lenguaje").slice(0,50)+" · "+Number(item.forks_count||0)+" bifurcaciones"),
    // Construct the destination ourselves instead of trusting URLs from API data.
    link("Abrir repositorio","https://github.com/"+name));
  }catch(error){
   if(requestId===latest)output.textContent=error.name==="AbortError"?"La consulta tardó demasiado.":error.message?.startsWith?.("Repositorio")||error.message?.startsWith?.("GitHub")||error.message?.startsWith?.("El repositorio")?error.message:"No se pudo consultar GitHub.";
  }finally{clearTimeout(timer);if(requestId===latest)lookup.disabled=false;}
 });
 root.append(card("GitHub · repositorios públicos","Envía a GitHub solo el nombre del repositorio para consultar su descripción, lenguaje y estrellas. No requiere ni utiliza claves.",repoForm,output));
 return root;
}
/** Developer API instructions, never a fabricated cloud API key. */
export function createDeveloperPanel(){
 const root=el("div","nexus-integration-panel");
 const badge=el("span","nexus-integration-badge","API local · CPU");
 root.append(badge,el("p","nexus-integration-muted","Usa el modelo propio de Nexus AI desde tus programas con una API real y una clave privada. Se ejecuta en tu computadora con Node.js; esta página de Firebase no ofrece un servidor de API."));
 root.append(card("1. Ejecuta Nexus API","Descarga el repositorio y ejecuta este comando. La terminal genera una clave privada que no se guarda en Firebase.",
  codeBlock("node api/server.mjs"),
  link("Repositorio e instalación","https://github.com/Josxe155/Nexus-AI/tree/main/api")));
 root.append(card("2. Consulta el modelo","En otro terminal Bash, introduce tu clave sin escribirla en el historial. Nunca la publiques ni la pegues en el navegador.",
  codeBlock('read -rsp "Clave Nexus API: " NEXUS_KEY; echo\ncurl -s http://127.0.0.1:8765/v1/models \\\n  -H "Authorization: Bearer ${NEXUS_KEY}"')));
 root.append(card("3. Envía una pregunta","El servidor devuelve JSON y utiliza exclusivamente la CPU del dispositivo.",
  codeBlock('curl -s http://127.0.0.1:8765/v1/chat \\\n  -H "Authorization: Bearer ${NEXUS_KEY}" \\\n  -H "Content-Type: application/json" \\\n  --data \'{"message":"¿Quién eres?"}\'\nunset NEXUS_KEY')));
 root.append(card("Seguridad y límites","La API solo escucha en 127.0.0.1; no expongas el puerto a Internet. La clave generada cambia al reiniciar. Una consulta a la vez, 20 por minuto, contexto de 96 tokens. El modelo es experimental.",
  link("Documentación de Nexus API","https://github.com/Josxe155/Nexus-AI/blob/main/api/README.md")));
 return root;
}
