import model from "./dot-weights.mjs?v=19";

const actions = {
  canvas:["Escribir en Canvas","Documentos y Markdown"],
  codePanel:["Nexus Codex","JavaScript, JSON y HTML"],
  summary:["Resumir","Texto, archivo o chat actual"],
  visionStudio:["Vision Mini","Generar ilustraciones locales"],
  imageStudio:["Diseñar","Carteles y portadas en PNG"],
  next:["Nexus Live","Conversación por voz"],
  projects:["Proyectos","Organizar conversaciones"],
  models:["Modelos","Elegir el modo de generación"],
  settings:["Configuración","Tema, cuenta y privacidad"]
};

export function recommend(query){
  const plain=query.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const grams=new Set();
  for(const token of plain.match(/[a-z0-9]{3,}/g)||[]){
    const word="_"+token+"_";
    for(let i=0;i<token.length;i++) grams.add(word.slice(i,i+3));
  }
  const norm=Math.hypot(...Array.from(grams,g=>model.idf[g]||5));
  if(!norm)return [];
  return Object.entries(model.weights).map(([id,weights])=>{
    let score=0;
    for(const g of grams)score+=(weights[g]||0)*(model.idf[g]||0);
    return {id,score:score/norm};
  }).filter(item=>item.score>.105).sort((a,b)=>b.score-a.score).map(item=>item.id);
}

export function setupDot(ui,prompt){
  const panel=document.querySelector("#dot-panel");
  const search=panel.querySelector("input");
  const list=panel.querySelector(".dot-actions");
  const hint=panel.querySelector("p");
  function render(){
    const matches=recommend(search.value);
    hint.textContent=!search.value.trim()?"Dime qué quieres hacer y te sugeriré una herramienta local.":
      matches.length?"Mi sugerencia para ti":"No encontré una coincidencia clara. Elige una herramienta.";
    list.replaceChildren();
    for(const id of new Set([...matches,...Object.keys(actions)])){
      const button=document.createElement("button");
      const note=document.createElement("small");
      button.textContent=actions[id][0];
      note.textContent=actions[id][1];
      button.append(note);
      if(matches[0]===id)button.className="recommended";
      button.onclick=()=>{panel.close();ui[id]();};
      list.append(button);
    }
    list.scrollTop=0;
  }
  function open(){
    search.value=prompt.value.slice(0,250);
    render();
    panel.showModal();
    search.select();
  }
  search.oninput=render;
  search.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();panel.close();return;}if(e.key==="Enter"&&!e.isComposing){e.preventDefault();if(recommend(search.value).length)list.firstChild.click();}};
  panel.onclose=()=>{if(!panel.open)search.value="";};
  panel.querySelector(".dismiss").onclick=()=>panel.close();
  document.querySelector("#dot").onclick=open;
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!document.querySelector("dialog[open]")){
      e.preventDefault();open();
    }
  });
}
