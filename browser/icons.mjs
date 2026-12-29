/* Local stroke icon system. No icon font, tracking, remote assets or HTML insertion. */
const paths = {
 menu:'<path d="M4 8h16M4 16h10"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 voice:'<path d="M3 10v4M7.5 7v10M12 3v18M16.5 7v10M21 10v4"/>',
 code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 17 5-5 4 4 3-3 5 5"/>',
 space:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
 plug:'<path d="M8 3v6m8-6v6M6 9h12v3a6 6 0 0 1-6 6v3m-3 0h3"/>',
 folder:'<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
 account:'<circle cx="12" cy="7.5" r="3.5"/><path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2"/>',
 new:'<path d="M11 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8m3.5 1.5 4 4-9 9-5.5 1.5L7.5 15z"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 settings:'<path d="m10 3-1 3-2 1-3-.3-2 3.2 2 2.2v2l-2 2.2 2 3.2 3-.3 2 1 1 3h4l1-3 2-1 3 .3 2-3.2-2-2.2v-2l2-2.2-2-3.2-3 .3-2-1-1-3z" transform="translate(0 -1) scale(1 .98)"/><circle cx="12" cy="12" r="3"/>',
 more:'<circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 mic:'<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6"/>',
 send:'<path d="M12 20V4m-7 7 7-7 7 7"/>',
 stop:'<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
 edit:'<path d="m15 5 4 4M4 20l1.5-5.5L16 4a2.8 2.8 0 0 1 4 4L9.5 18.5z"/>',
 retry:'<path d="M20 8v5h-5M4 16v-5h5M5 9a8 8 0 0 1 13-3l2 3M19 15a8 8 0 0 1-13 3l-2-3"/>',
 like:'<path d="M7 10v11H3V10zm0 0 4-7c2-1 3 1 2 3l-.5 3H19a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H7"/>',
 dislike:'<path d="M7 14V3H3v11zm0 0 4 7c2 1 3-1 2-3l-.5-3H19a2 2 0 0 0 2-2l-2-8a2 2 0 0 0-2-2H7"/>',
 share:'<path d="M12 16V3m-5 5 5-5 5 5M5 13v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>',
 canvas:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
 speak:'<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/>',
 check:'<path d="m4 12 5 5L20 6"/>', error:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 sliders:'<path d="M4 7h7m4 0h5M4 17h3m4 0h9M11 4v6m-4 4v6"/>',
 site:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M6.5 6.5h.01M9 6.5h.01"/>',
 key:'<circle cx="8" cy="8" r="4"/><path d="m11 11 10 10m-5-5 3-3m-5 1 3-3"/>',
 summary:'<path d="M5 4h14M5 9h14M5 14h9M5 19h9M18 14l3 3-3 3"/>',
 chevron:'<path d="m7 10 5 5 5-5"/>',
};
const ns='http://www.w3.org/2000/svg';
export function makeIcon(name){
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('class','nx-icon');svg.dataset.nexusIcon=name;
 // Only fixed, local strings above are parsed; never use user-provided markup.
 // Importing DOM nodes rather than assigning innerHTML works with strict CSP.
 const source=Object.hasOwn(paths,name)?paths[name]:paths.grid;
 const parsed=new DOMParser().parseFromString('<svg xmlns="'+ns+'">'+source+'</svg>','image/svg+xml');
 for(const child of parsed.documentElement.children)svg.append(document.importNode(child,true));
 return svg;
}
const ids={
 'open-menu':'menu','close-menu':'close','side-home':'home','side-chats':'voice','side-tools':'code','side-more':'grid','side-images':'image','side-space':'space','side-plugins':'plug','side-projects':'folder','account':'account','new-side':'new','search-toggle':'search','about':'settings',
 'voice':'voice','new':'new','chat-menu':'more','plus':'plus','mic':'mic','send':'send','stop':'stop','nav-home':'home','nav-chats':'voice','nav-tools':'code','nav-more':'grid',
};
function install(el,name){
 if(!el||el.querySelector('svg[data-nexus-icon="'+name+'"]'))return;
 const old=el.querySelector('svg'),svg=makeIcon(name);
 if(old)old.replaceWith(svg);else if(el.id==='close-menu')el.replaceChildren(svg);else el.prepend(svg);
}
export function refreshStaticIcons(){
 for(const [id,name] of Object.entries(ids))install(document.getElementById(id),name);
 const brand=document.getElementById('model-info'),arrow=brand?.querySelector('.chevron');
 if(arrow && !arrow.dataset.nexusIcon){const icon=makeIcon('chevron');icon.classList.add('chevron');arrow.replaceWith(icon);}
 const search=document.querySelector('#search-wrap > span');if(search)search.replaceWith(makeIcon('search'));
}
const actionNames={'Copiar':'copy','Editar mensaje':'edit','Regenerar respuesta':'retry','Me gusta':'like','No me gusta':'dislike','Compartir respuesta':'share','Abrir respuesta en Canvas':'canvas','Leer respuesta en voz alta':'speak'};
const tileNames={space:'space',projects:'folder',images:'image',scheduled:'clock',code:'code',plugins:'plug',personalize:'sliders',sites:'site',canvas:'canvas',summary:'summary',developer:'key'};
function decorateAction(el){
 const name=el.textContent==='✓'?'check':el.textContent==='!'?'error':actionNames[el.getAttribute('aria-label')];
 if(name && !el.querySelector('svg[data-nexus-icon="'+name+'"]'))el.replaceChildren(makeIcon(name));
}
/* Optional observer for existing dynamic controls, including flash after Copiar.
 * Work is restricted to changed subtrees, not the whole DOM every token. */
export function decorateMessageActions(){
 const root=document.getElementById('messages');if(!root)return ()=>{};
 const visit=node=>{if(node?.nodeType!==1)return;if(node.matches('.message-action'))decorateAction(node);else node.querySelectorAll('.message-action').forEach(decorateAction);};
 visit(root);
 const observer=new MutationObserver(records=>{for(const r of records){if(r.target?.nodeType===1&&r.target.matches('.message-action')&&!r.target.querySelector('svg'))decorateAction(r.target);for(const n of r.addedNodes)visit(n);}});
 observer.observe(root,{childList:true,subtree:true});return ()=>observer.disconnect();
}
export function decorateMoreIcons(){
 const root=document.getElementById('nexus-screen');if(!root)return ()=>{};
 function visit(node){if(node?.nodeType!==1)return;const tiles=node.matches('.more-tile[data-id]')?[node]:node.querySelectorAll('.more-tile[data-id]');for(const tile of tiles){if(tileNames[tile.dataset.id])install(tile,tileNames[tile.dataset.id]);}const navs=node.matches('.more-bottom-nav')?[node]:node.querySelectorAll('.more-bottom-nav');for(const nav of navs)for(const button of nav.querySelectorAll('button')){const name={'Inicio':'home','Next':'voice','Nexus Live':'voice','Más':'grid'}[button.getAttribute('aria-label')];if(name)install(button,name);}}
 visit(root);const observer=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)visit(n);});observer.observe(root,{childList:true,subtree:true});return ()=>observer.disconnect();
}
