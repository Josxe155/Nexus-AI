// One multimodal model with an optional vision projector from the same checkpoint.
export const UNIFIED=Object.freeze({
 id:"nexus-unified",name:"Nexus AI",base:"Qwen3.5-4B",parameters:4659865088,
 repository:"unsloth/Qwen3.5-4B-GGUF",revision:"e87f176479d0855a907a41277aca2f8ee7a09523",
 license:"Apache-2.0",bytes:3413361504,
 files:Object.freeze([
  Object.freeze({name:"Qwen3.5-4B-Q4_K_M.gguf",size:2740937888,sha256:"00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4"}),
  Object.freeze({name:"mmproj-F16.gguf",size:672423616,sha256:"cd88edcf8d031894960bb0c9c5b9b7e1fea6ebee02b9f7ce925a00d12891f864"})
 ])
});
export const modelURL=file=>"https://huggingface.co/"+UNIFIED.repository+"/resolve/"+UNIFIED.revision+"/"+file;
export const modelSource=()=>({url:modelURL(UNIFIED.files[0].name),mmprojUrl:modelURL(UNIFIED.files[1].name)});
export function automaticDownload({cached=false,consent=false,saveData=false,connection="",mobile=false,memory=0,freeBytes=Infinity}={}){
 if(cached)return {start:true,reason:"cached"};
 if(saveData)return {start:false,reason:"data-saver"};
 if(freeBytes<UNIFIED.bytes+250_000_000)return {start:false,reason:"space"};
 if(consent)return {start:true,reason:"approved"};
 if(["wifi","ethernet"].includes(connection)&&(!memory||memory>=4))return {start:true,reason:"unmetered"};
 if(!mobile&&memory>=8&&connection!=="cellular")return {start:true,reason:"desktop"};
 return {start:false,reason:"authorization"};
}
export async function cachedModel(){
 try{
  const {CacheManager}=await import("./vendor/wllama.min.mjs");
  const files=await new CacheManager().list();
  return UNIFIED.files.every(f=>files.some(x=>x.metadata?.originalURL===modelURL(f.name)&&x.size===f.size&&x.metadata.originalSize===f.size));
 }catch{return false;}
}
