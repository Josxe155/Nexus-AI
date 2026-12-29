/* Nexus Canvas & Code. No remote execution, uploads, or outside integrations. */
const MAX_DOC=30000, MAX_JS=12000;
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const action=(label,fn,cls='studio-button')=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;};
const field=(tag,label,cls)=>{const e=el(tag,cls);e.setAttribute('aria-label',label);return e;};
function download(content,name,mime='text/plain;charset=utf-8'){
 const url=URL.createObjectURL(new Blob([content],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function titleToFile(title){return (String(title||'documento').replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-').slice(0,70)||'documento');}
// Safe, intentionally small Markdown renderer. All user content is text, never HTML.
export function renderDocument(markdown,target){
 target.replaceChildren();let list=null,code=null;
 for(const line of String(markdown).slice(0,MAX_DOC).split('\n')){
  if(/^\s*```/.test(line)){list=null;if(code){code=null;}else{const pre=el('pre'),c=el('code');pre.append(c);target.append(pre);code=c;}continue;}
  if(code){code.textContent+=line+'\n';continue;}
  if(!line.trim()){list=null;continue;}
  const heading=line.match(/^(#{1,3})\s+(.*)$/),bullet=line.match(/^\s*[-*]\s+(.*)$/),ordered=line.match(/^\s*\d+\.\s+(.*)$/);
  if(heading){list=null;const h=el('h'+heading[1].length);inline(h,heading[2]);target.append(h);}
  else if(bullet||ordered){const tag=bullet?'UL':'OL';if(list?.tagName!==tag){list=el(tag.toLowerCase());target.append(list);}const li=el('li');inline(li,(bullet||ordered)[1]);list.append(li);}
  else{list=null;const p=el(line.startsWith('> ')?'blockquote':'p');inline(p,line.replace(/^> /,''));target.append(p);}
 }
}
function inline(node,text){for(const token of text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)){if(!token)continue;if(token.startsWith('**')&&token.endsWith('**'))node.append(el('strong','',token.slice(2,-2)));else if(token.startsWith('*')&&token.endsWith('*'))node.append(el('em','',token.slice(1,-1)));else if(token.startsWith('`')&&token.endsWith('`'))node.append(el('code','',token.slice(1,-1)));else node.append(document.createTextNode(token));}}
export function createCanvas({initial={},initialText,onChange=()=>{},onUse,onAsk=onUse||(()=>{}),onNotice=()=>{}}={}){
 if(initialText!==undefined)initial={title:initial?.title||'Sin título',text:initialText};
 const root=el('section','nexus-studio canvas-studio');root.setAttribute('aria-label','Canvas');
 const title=field('input','Título del documento','studio-title'),input=field('textarea','Editor de documento','studio-editor document-editor'),preview=el('article','studio-document'),status=el('span','studio-status');status.setAttribute('role','status');
 title.maxLength=100;title.value=String(initial?.title||'Sin título').slice(0,100);input.maxLength=MAX_DOC;input.value=String(typeof initial==='string'?initial:initial?.text||'').slice(0,MAX_DOC);input.placeholder='Escribe, corrige y organiza tus ideas…';
 const head=el('div','studio-head');head.append(title,el('span','studio-tag','Canvas · local'));
 const toolbar=el('div','studio-toolbar');toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','Formato del documento');
 let history=[input.value],index=0;const remember=()=>{if(history[index]!==input.value){history=history.slice(0,index+1);history.push(input.value);if(history.length>50)history.shift();index=history.length-1;}};
 function update(){renderDocument(input.value,preview);const words=input.value.trim()?input.value.trim().split(/\s+/u).length:0;status.textContent=`${words} ${words===1?'palabra':'palabras'} · ${input.value.length.toLocaleString('es')} caracteres`;onChange({title:title.value,text:input.value});}
 function change(){remember();update();}
 function format(before,after='',fallback='texto'){
  const start=input.selectionStart,end=input.selectionEnd,chosen=input.value.slice(start,end)||fallback,repl=before+chosen+after;if(input.value.length-(end-start)+repl.length>MAX_DOC){onNotice('El documento alcanzó su límite de texto.');return;}
  input.setRangeText(repl,start,end,'select');input.focus();change();
 }
 toolbar.append(action('Deshacer',()=>{if(index>0){input.value=history[--index];update();}}),action('Rehacer',()=>{if(index<history.length-1){input.value=history[++index];update();}}));
 for(const [label,before,after,fallback] of [['Negrita','**','**','texto'],['Cursiva','*','*','texto'],['Título','# ','','Título'],['Lista','- ','','Elemento'],['Cita','> ','','Cita'],['Código','`','`','código']]){const b=action(label,()=>format(before,after,fallback));b.onpointerdown=e=>e.preventDefault();toolbar.append(b);}
 const viewbar=el('div','studio-toolbar studio-modes');viewbar.setAttribute('aria-label','Vista del documento');const panels=el('div','studio-panels canvas-panels');const editorPanel=el('div','studio-panel'),previewPanel=el('div','studio-panel');editorPanel.append(el('h3','studio-panel-title','Documento'),input);previewPanel.append(el('h3','studio-panel-title','Vista previa'),preview);panels.append(editorPanel,previewPanel);
 const modes=['Edición','Vista previa','Dividido'].map((label,i)=>action(label,()=>setMode(i)));function setMode(i){panels.dataset.mode=String(i);editorPanel.hidden=i===1;previewPanel.hidden=i===0;modes.forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));}viewbar.append(...modes);setMode(globalThis.matchMedia?.('(min-width: 900px)').matches?2:0);
 const tools=el('div','studio-toolbar');tools.append(action('Descargar Markdown',()=>download(input.value,titleToFile(title.value)+'.md')),action('Descargar texto',()=>download(input.value,titleToFile(title.value)+'.txt')),action('Consultar a Nexus AI',()=>{const value=input.value.slice(input.selectionStart,input.selectionEnd)||input.value;if(!value.trim()){onNotice('Escribe o selecciona texto primero.');return;}onAsk('Ayúdame a revisar este documento:\n'+value.slice(0,4000));},'studio-button studio-primary'));
 const find=field('input','Buscar texto','studio-mini-input');find.placeholder='Buscar texto';const replace=field('input','Reemplazar con','studio-mini-input');replace.placeholder='Reemplazar con';const findTools=el('div','studio-toolbar studio-find');findTools.append(find,replace,action('Buscar siguiente',()=>{const query=find.value;if(!query)return;let at=input.value.indexOf(query,input.selectionEnd);if(at<0)at=input.value.indexOf(query);if(at>=0){setMode(0);input.focus();input.setSelectionRange(at,at+query.length);}else onNotice('No se encontró el texto.');}),action('Reemplazar todo',()=>{const query=find.value;if(!query)return;const next=input.value.split(query).join(replace.value);if(next.length>MAX_DOC){onNotice('El reemplazo supera el límite de texto.');return;}input.value=next;change();}));
 title.oninput=update;input.oninput=change;root.append(head,toolbar,viewbar,panels,findTools,tools,status);renderDocument(input.value,preview);status.textContent=`${input.value.trim()?input.value.trim().split(/\s+/u).length:0} palabras · ${input.value.length.toLocaleString('es')} caracteres`;return root;
}
// Allow a small, static HTML subset; no navigation, active code, SVG, forms, external resources.
export function safeHtmlPreview(source){
 // Parsing inside a template avoids loading resources before sanitization.
 const doc=document.createElement('template');doc.innerHTML=String(source).slice(0,MAX_DOC);const fragment=doc.content;
 for(const e of fragment.querySelectorAll('script,iframe,frame,object,embed,link,meta,base,form,svg,math,video,audio,source,portal,fencedframe,template,noscript'))e.remove();
 for(const e of fragment.querySelectorAll('*'))for(const a of [...e.attributes]){const n=a.name.toLowerCase();if(/^on/.test(n)||['href','action','formaction','srcset','ping','target','background','poster','data','srcdoc','is'].includes(n)||(n==='src'&&!/^data:image\/(?:png|jpeg|webp);base64,/i.test(a.value)))e.removeAttribute(a.name);}
 return '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'; object-src \'none\'"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'+doc.innerHTML+'</body></html>';
}
// Real JavaScript execution inside a dedicated worker CREATED by an opaque-origin sandboxed iframe.
// Blob worker inherits frame CSP, which blocks all network and scripts except this worker.
// Neither frame nor worker shares the site's storage, cookies, DOM or credentials.
const workerSource=`self.onmessage=async({data})=>{let n=0;const safe=(x)=>{try{let s=typeof x==='string'?x:JSON.stringify(x);return String(s??x).slice(0,1500)}catch{return '[objeto no serializable]'}};const emit=(kind,values)=>{if(n++<50)postMessage({kind,text:values.map(safe).join(' ').slice(0,2000)})};const console=Object.freeze({log:(...a)=>emit('log',a),info:(...a)=>emit('log',a),warn:(...a)=>emit('warn',a),error:(...a)=>emit('error',a)});try{const fn=new Function('console','"use strict";\\n'+String(data.code));const result=await fn(console);if(result!==undefined)emit('result',[result]);postMessage({kind:'done',text:'Ejecución terminada.'})}catch(e){postMessage({kind:'error',text:String(e?.message||e).slice(0,2000)});postMessage({kind:'done',text:'Ejecución terminada con error.'})}};`;
export function runLocalJavaScript(code,{onOutput=()=>{},onDone=()=>{},timeout=1800}={}){
 if(String(code).length>MAX_JS){onDone('Límite de 12.000 caracteres.');return ()=>{};}
 const id=globalThis.crypto.randomUUID(),frame=document.createElement('iframe');frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.title='Ejecutor aislado de JavaScript';
 const boot=`(() => { const id=${JSON.stringify(id)};let worker;addEventListener('message', e=>{if(e.source!==parent||e.data?.id!==id)return;if(e.data?.kind==='stop'){worker?.terminate();return;}if(e.data?.kind!=='run'||worker)return;try{worker=new Worker(URL.createObjectURL(new Blob([${JSON.stringify(workerSource)}],{type:'text/javascript'})));worker.onmessage=ev=>parent.postMessage({...ev.data,id},'*');worker.onerror=()=>parent.postMessage({id,kind:'done',text:'El navegador no pudo ejecutar el código aislado.'},'*');worker.postMessage({code:e.data.code});}catch{parent.postMessage({id,kind:'done',text:'El navegador no admite este ejecutor aislado.'},'*');}});parent.postMessage({id,kind:'ready'},'*');})();`;
 // Nonce for the fixed bootstrap. No remote network/frames/storage privileges.
 frame.srcdoc=`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-nexus-local' 'unsafe-eval'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'"><script nonce="nexus-local">${boot}</script>`;
 let done=false,started=false,timer,rows=0;const finish=message=>{if(done)return;done=true;clearTimeout(timer);window.removeEventListener('message',recv);try{frame.contentWindow?.postMessage({id,kind:'stop'},'*')}catch{}frame.remove();onDone(message);};
 function recv(e){const d=e.data;if(e.source!==frame.contentWindow||d?.id!==id||done)return;if(d.kind==='ready'&&!started){started=true;frame.contentWindow.postMessage({id,kind:'run',code:String(code)},'*');return;}if(d.kind==='done'){finish(String(d.text).slice(0,2000));return;}if(['log','warn','error','result'].includes(d.kind)&&rows++<50)onOutput(d.kind,String(d.text).slice(0,2000));}
 window.addEventListener('message',recv);timer=setTimeout(()=>finish(started?'Tiempo máximo alcanzado. Ejecución detenida.':'El ejecutor aislado no está disponible.'),Math.max(500,Math.min(5000,timeout)));document.body.append(frame);return ()=>finish('Ejecución detenida.');
}
export function createCodeStudio({initial='',initialText,onChange=()=>{},onUse,onAsk=onUse||(()=>{}),onNotice=()=>{}}={}){
 if(initialText!==undefined)initial=initialText;
 const root=el('section','nexus-studio code-studio');root.setAttribute('aria-label','Nexus Codex');const input=field('textarea','Editor de código','studio-editor studio-code-editor');input.maxLength=MAX_DOC;input.spellcheck=false;input.value=String(typeof initial==='object'?initial.code||'':initial||'').slice(0,MAX_DOC);input.placeholder='Escribe código, HTML o JSON…';const out=el('pre','studio-console','La salida aparecerá aquí.');out.setAttribute('role','log');out.setAttribute('aria-live','polite');const iframe=el('iframe','studio-code-preview');iframe.title='Vista previa HTML';iframe.setAttribute('sandbox','');iframe.hidden=true;const select=field('select','Lenguaje','studio-language');for(const [k,t] of [['javascript','JavaScript'],['json','JSON'],['html','HTML / CSS'],['text','Texto / otros']]){const o=el('option','',t);o.value=k;select.append(o);}select.value=typeof initial==='object'&&['javascript','json','html','text'].includes(initial.language)?initial.language:'javascript';const save=()=>onChange(input.value);input.oninput=save;
 const header=el('div','studio-head');header.append(el('strong','','Nexus Codex'),select);const bar=el('div','studio-toolbar');const status=el('p','studio-status','La ejecución JavaScript es local, aislada y tiene un límite de tiempo. No dispone de shell, red ni acceso a repositorios.');status.setAttribute('role','status');
 let cancel=null,buffer=[];const output=(kind,text)=>{buffer.push((kind==='log'?'':kind+': ')+text);out.textContent=buffer.slice(0,50).join('\n');};const reset=()=>{buffer=[];out.textContent='';iframe.hidden=true;out.hidden=false;};const finish=message=>{cancel=null;status.textContent=message;run.disabled=false;stop.disabled=true;if(!buffer.length)out.textContent='Sin salida.';};
 function validate(){try{const data=JSON.parse(input.value);input.value=JSON.stringify(data,null,2);save();reset();output('result','JSON válido.');status.textContent='Formato aplicado.';}catch(e){reset();output('error',String(e.message));status.textContent='JSON no válido.';}}
 function preview(){reset();iframe.srcdoc=safeHtmlPreview(input.value);iframe.hidden=false;out.hidden=true;status.textContent='Vista estática. Scripts y recursos externos bloqueados.';}
 const run=action('Ejecutar',()=>{if(cancel)return;if(select.value==='json'){validate();return;}if(select.value==='html'){preview();return;}if(select.value!=='javascript'){onNotice('Para ejecutar, elige JavaScript, JSON o HTML.');return;}reset();status.textContent='Ejecutando en el dispositivo…';run.disabled=true;stop.disabled=false;const end=message=>{finish(message);};cancel=runLocalJavaScript(input.value,{onOutput:output,onDone:end});if(run.disabled===false)cancel=null;},'studio-button studio-primary');const stop=action('Detener',()=>cancel?.());stop.disabled=true;
 bar.append(run,stop,action('Formatear JSON',validate),action('Vista previa HTML',preview),action('Descargar código',()=>{const suffix={javascript:'js',json:'json',html:'html',text:'txt'}[select.value];download(input.value,'nexus-codigo.'+suffix,select.value==='html'?'text/html':'text/plain;charset=utf-8');}),action('Consultar a Nexus AI',()=>{if(!input.value.trim()){onNotice('Escribe código primero.');return;}onAsk('Ayúdame con este código:\n'+input.value.slice(0,4000));}));
 const file=el('input');
 file.type='file';
 file.hidden=true;
 file.accept='.js,.mjs,.json,.html,.htm,.txt,.css,.md';
 file.onchange=async()=>{
   const source=file.files[0];
   file.value='';
   if(!source||cancel)return;
   if(source.size>4*MAX_DOC){status.textContent='Archivo demasiado grande.';return;}
   try{
     const text=await source.text();
     if(!root.isConnected||cancel)return;
     if(text.length>MAX_DOC||text.includes('\0')){
       status.textContent='Usa un archivo de texto de hasta 30 000 caracteres.';
       return;
     }
     if(input.value&&!confirm('¿Reemplazar el borrador actual por el archivo?'))return;
     select.value=({js:'javascript',mjs:'javascript',json:'json',html:'html',htm:'html'})[source.name.split('.').pop().toLowerCase()]||'text';
     input.value=text;
     save();
     reset();
     status.textContent=source.name+' · Cargado sin ejecutar';
   }catch{status.textContent='No se pudo leer el archivo.';}
 };
 bar.append(file,action('Abrir archivo',()=>file.click()));
 input.addEventListener('keydown',event=>{
   if((event.ctrlKey||event.metaKey)&&event.key==='Enter'&&!event.isComposing){
     event.preventDefault();
     run.click();
   }
 });
 const panels=el('div','studio-panels code-panels'),editorPanel=el('div','studio-panel'),resultPanel=el('div','studio-panel');editorPanel.append(el('h3','studio-panel-title','Código'),input);resultPanel.append(el('h3','studio-panel-title','Resultado'),out,iframe);panels.append(editorPanel,resultPanel);root.append(header,bar,panels,status);
 // Shut down execution as soon as the studio is removed (e.g. leave panel/account).
 let dialog=null;const onClose=()=>cancel?.();const cleanup=()=>{cancel?.();dialog?.removeEventListener('close',onClose);observer.disconnect();};const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup();else if(dialog&&!dialog.open)onClose();});queueMicrotask(()=>{if(root.isConnected){dialog=root.closest('dialog');dialog?.addEventListener('close',onClose);observer.observe(document.body,{childList:true,subtree:true});if(dialog)observer.observe(dialog,{attributes:true,attributeFilter:['open']});}});return root;
}
