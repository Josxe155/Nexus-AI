// Fixed, local-only install operations. Browser requests cannot specify a URL,
// command, path, shell arguments, or a model revision.
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {dirname,join,resolve,basename} from "node:path";
import {LLM_MODELS} from "./llm.mjs";
const ROOT=dirname(fileURLToPath(import.meta.url));
export const INSTALL_IDS=Object.freeze([...Object.keys(LLM_MODELS),"nexus-vision-pro","nexus-live-whisper"]);
export function installPlan(id,acceptLicense=false){
 if(!INSTALL_IDS.includes(id))throw Error("Modelo no instalable.");
 if(LLM_MODELS[id])return [join(ROOT,"download-models.py"),id];
 if(id==="nexus-vision-pro"){
  if(acceptLicense!==true)throw Error("Debes aceptar la licencia CreativeML Open RAIL-M.");
  return [join(ROOT,"install-image.py"),"--weights-only","--accept-model-license"];
 }
 const args=[join(ROOT,"download-voice.py")];
 if(process.env.NEXUS_WHISPER_MODEL){
  const target=resolve(process.env.NEXUS_WHISPER_MODEL);
  if(basename(target)!=="ggml-medium-q5_0.bin")throw Error("La ubicación personalizada de Whisper requiere instalación manual.");
  args.push("--dest",dirname(target));
 }
 return args;
}
export async function installLocalModel({id,acceptLicense=false,signal,onStatus=()=>{}}={}){
 const args=installPlan(id,acceptLicense);
 if(signal?.aborted)throw Error("Instalación cancelada.");
 const python=process.platform==="win32"?"python":"python3";
 return new Promise((resolveTask,reject)=>{
  const child=spawn(python,["-u",...args],{cwd:ROOT,shell:false,windowsHide:true,stdio:["ignore","pipe","pipe"]});
  let pending="",timer,ended=false;
  const cancel=()=>{if(ended)return;child.kill("SIGINT");timer=setTimeout(()=>child.kill("SIGKILL"),5000);timer.unref?.();};
  const done=(error)=>{if(ended)return;ended=true;clearTimeout(timer);signal?.removeEventListener("abort",cancel);error?reject(error):resolveTask("Pesos verificados e instalados.");};
  signal?.addEventListener("abort",cancel,{once:true});if(signal?.aborted)cancel();
  onStatus("Descargando y verificando los pesos…");
  child.stdout.setEncoding("utf8");child.stdout.on("data",s=>{
   pending+=s;if(pending.length>4000)pending=pending.slice(-4000);
   const lines=pending.split(/\r?\n/);pending=lines.pop();
   for(const line of lines){
    const progress=line.match(/^([0-9]{1,3}(?:\.[0-9])?)%/);
    const mib=line.match(/:\s*(\d+) MiB$/);
    if(progress)onStatus("Descargando: "+Math.min(100,Number(progress[1]))+" %");
    else if(mib)onStatus("Descargados: "+mib[1]+" MiB");
   }
  });
  // Never disclose subprocess logs (local paths, environment) to the browser.
  child.stderr.resume();
  child.once("error",()=>done(Error("No se pudo iniciar Python 3 en el motor local.")));
  child.once("close",code=>done(signal?.aborted?Error("Instalación cancelada."):code===0?null:Error("Descarga no completada. Comprueba el espacio, la conexión y el archivo local.")));
 });
}
