import {NexusCPU,parseSafeTensors} from "./engine.mjs";
let model, current;
const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error("No se pudo abrir el modelo");return r;};
async function init(){
 const [c,t,b]=await Promise.all([read("./model/config.json").then(r=>r.json()),read("./model/tokenizer.json").then(r=>r.json()),read("./model/model.safetensors").then(r=>r.arrayBuffer())]);
 model=new NexusCPU(c,t,parseSafeTensors(b));postMessage({type:"ready",parameters:c.training.parameters});
}
init().catch(e=>postMessage({type:"error",error:e.message}));
onmessage=async({data})=>{
 if(data.type==="stop"){if(current) current.aborted=true;return;}
 if(data.type!=="ask"||current||!model)return;
 current={aborted:false};const id=data.id;
 try{let answer=await model.generate(data.message,data.history,value=>postMessage({type:"token",value,id}),current,{sample:!!data.sample});if(!answer&&!current.aborted)answer=await model.generate(data.message,data.history,value=>postMessage({type:"token",value,id}),current,{sample:true});postMessage({type:"done",id,answer,stopped:current.aborted});}
 catch(e){postMessage({type:"done",id,answer:"",error:e.message});}
 finally{current=null;}
};
