// Nexus Vision Mini — learned 32×32 grayscale illustrations from an original
// synthetic dataset. A small conditional neural network, no external model/API.
// Palettes colorize the learned raster separately. Not general text-to-image.
export const VISION_CATEGORIES=Object.freeze([
  {id:"montanas",label:"Montañas"},
  {id:"planeta",label:"Planeta"},
  {id:"mar",label:"Mar y velero"},
  {id:"formas",label:"Formas abstractas"}
].map(Object.freeze));
export const VISION_PALETTES=Object.freeze({
  ember:Object.freeze(["#100d12","#47232c","#a8503b","#ef9b63","#ffe8ac"]),
  ocean:Object.freeze(["#08101c","#223d55","#68869c","#f09a61","#ffecbb"]),
  twilight:Object.freeze(["#131020","#3c3163","#8a6e99","#df9dbc","#f9e7d5"]),
  forest:Object.freeze(["#0c1a19","#2c514c","#6c8a6c","#d0ab65","#f9ecc9"]),
  mono:Object.freeze(["#141414","#404040","#808080","#bdbdbd","#f4f4f4"])
});
const DIMS=[9,96,128,1024],SIDE=32,LATENT=5;
const REQUIRED_CLASSES=VISION_CATEGORIES.map(c=>c.id);
function assert(condition,message){if(!condition)throw new Error(message);}
function decodeTensor(tensor,shape){
  assert(Array.isArray(tensor?.shape)&&tensor.shape.length===shape.length&&shape.every((v,i)=>v===tensor.shape[i]),"Forma de pesos incompatible.");
  assert(Number.isFinite(tensor.scale)&&tensor.scale>0&&tensor.scale<10,"Escala de pesos no válida.");
  const count=shape.reduce((a,b)=>a*b,1);
  assert(typeof tensor.data==="string"&&tensor.data.length===Math.ceil(count/3)*4,"Longitud de pesos no válida.");
  const data=atob(tensor.data);assert(data.length===count,"Longitud de pesos no válida.");
  const values=new Float32Array(count);
  for(let i=0;i<count;i++){const v=data.charCodeAt(i);values[i]=(v>127?v-256:v)*tensor.scale;}
  return values;
}
function layer(input,weights,bias,activate){
  const n=bias.length,out=new Float32Array(n);
  out.set(bias);
  for(let i=0;i<input.length;i++){
    const x=input[i];if(x===0)continue;
    const offset=i*n;
    for(let j=0;j<n;j++)out[j]+=x*weights[offset+j];
  }
  for(let j=0;j<n;j++)out[j]=activate==="relu"?Math.max(0,out[j]):1/(1+Math.exp(-Math.max(-18,Math.min(18,out[j]))));
  return out;
}
function categoryIndex(category){const i=REQUIRED_CLASSES.indexOf(category);assert(i!==-1,"Elige una categoría disponible.");return i;}
function latentFromSeed(seed){
  assert(Number.isInteger(seed)&&seed>=0&&seed<=4294967295,"La semilla debe ser un entero entre 0 y 4294967295.");
  let state=seed>>>0;
  return Array.from({length:LATENT},()=>{
    state=(state+0x6d2b79f5)>>>0;let t=state;
    t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);
    return (((t^(t>>>14))>>>0)/4294967296)*2-1;
  });
}
function colors(palette){
  const values=Array.isArray(palette)?palette:VISION_PALETTES[palette]||VISION_PALETTES.ocean;
  assert(values.length>=2&&values.length<=12&&values.every(v=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)),"Paleta de color no válida.");
  return values.map(s=>[parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)]);
}
export function colorizeVision(gray,palette="ocean"){
  assert(gray.length===SIDE*SIDE,"Raster no válido.");
  const stops=colors(palette),out=new Uint8ClampedArray(gray.length*4);
  for(let i=0;i<gray.length;i++){
    const p=Math.max(0,Math.min(1,gray[i]))*(stops.length-1);
    const lo=Math.floor(p),hi=Math.min(lo+1,stops.length-1),f=p-lo;
    for(let c=0;c<3;c++)out[i*4+c]=stops[lo][c]*(1-f)+stops[hi][c]*f;
    out[i*4+3]=255;
  }
  return out;
}
export function parseVisionMini(model){
  assert(model?.version===1&&model.side===SIDE&&model.latent===LATENT&&
    Array.isArray(model.classes)&&model.classes.length===REQUIRED_CLASSES.length&&REQUIRED_CLASSES.every((s,i)=>s===model.classes[i])&&
    Array.isArray(model.architecture)&&model.architecture.length===DIMS.length&&DIMS.every((d,i)=>d===model.architecture[i])&&Array.isArray(model.layers)&&model.layers.length===6,"Modelo Nexus Vision Mini incompatible.");
  const params=[];
  for(let i=0;i<DIMS.length-1;i++){
    params.push(decodeTensor(model.layers[2*i],[DIMS[i],DIMS[i+1]]),decodeTensor(model.layers[2*i+1],[DIMS[i+1]]));
  }
  function predict(input){
    assert(input.length===DIMS[0]&&Array.from(input).every(v=>Number.isFinite(v)&&Math.abs(v)<=1),"Entrada incompatible.");
    const h1=layer(input,params[0],params[1],"relu"),h2=layer(h1,params[2],params[3],"relu");
    return layer(h2,params[4],params[5],"sigmoid");
  }
  function generate({category="montanas",seed=0}={}){
    const x=new Float32Array(DIMS[0]);x[categoryIndex(category)]=1;
    x.set(latentFromSeed(seed),REQUIRED_CLASSES.length);
    return predict(x);
  }
  function render(canvas,{category="montanas",seed=0,palette="ocean",size=512,smooth=false}={}){
    assert(canvas?.getContext&&Number.isInteger(size)&&size>=32&&size<=1024,"Tamaño de imagen incompatible.");
    const rgba=colorizeVision(generate({category,seed}),palette);
    const mini=canvas.ownerDocument.createElement("canvas");
    mini.width=mini.height=SIDE;const miniCtx=mini.getContext("2d");
    assert(miniCtx,"Canvas 2D no disponible.");
    const pixels=miniCtx.createImageData(SIDE,SIDE);pixels.data.set(rgba);
    miniCtx.putImageData(pixels,0,0);
    canvas.width=canvas.height=size;const ctx=canvas.getContext("2d");
    assert(ctx,"Canvas 2D no disponible.");
    ctx.imageSmoothingEnabled=!!smooth;ctx.drawImage(mini,0,0,size,size);
    return canvas;
  }
  return Object.freeze({predict,generate,render,side:SIDE,parameters:params.reduce((n,p)=>n+p.length,0)});
}
let defaultPromise;
export function loadVisionMini(url=new URL("./vision/model.json",import.meta.url)){
  const defaultUrl=new URL("./vision/model.json",import.meta.url);
  const wanted=new URL(url,import.meta.url);
  // Fixed same-origin static weights only. No external providers or download destinations.
  assert(wanted.origin===defaultUrl.origin,"Solo pesos locales de Nexus Vision Mini.");
  const load=async()=>{
    const response=await fetch(wanted,{credentials:"same-origin",redirect:"error"});
    assert(response.ok,"No se pudieron cargar los pesos de Nexus Vision Mini.");
    const text=await response.text();assert(text.length<2_000_000,"Archivo de pesos demasiado grande.");
    return parseVisionMini(JSON.parse(text));
  };
  if(wanted.href!==defaultUrl.href)return load();
  if(!defaultPromise)defaultPromise=load().catch(e=>{defaultPromise=null;throw e;});
  return defaultPromise;
}
