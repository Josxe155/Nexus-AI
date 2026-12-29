// CPU-only inference. Implements the model in nexus_ai/lm.py using its own SafeTensors weights.
// No external API, GPU, WebGPU, or remote inference is used.
const textEncoder = new TextEncoder(), textDecoder = new TextDecoder();
const SPECIAL = {PAD:0,BOS:1,EOS:2,USER:3,ASSISTANT:4};
const byteToChar = new Array(256), charToByte = new Map();
let extra = 256;
for(let b=0;b<256;b++){
  const c=String.fromCodePoint((b>=33&&b<=126)||(b>=161&&b<=172)||(b>=174&&b<=255)?b:extra++);
  byteToChar[b]=c;charToByte.set(c,b);
}
const pieces=/'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
export class ByteBPE {
  constructor(spec){
    if(spec.model.type!=="BPE")throw Error("Tokenizador incompatible");
    this.vocab=spec.model.vocab;
    this.tokens=[];for(const [k,v] of Object.entries(this.vocab))this.tokens[v]=k;
    this.ranks=new Map(spec.model.merges.map((m,i)=>[m.join("\0"),i]));
  }
  encode(input){
    const text=input.replaceAll("<|","‹|").normalize("NFC"),out=[];
    for(const part of text.match(pieces)||[]){
      let seq=Array.from(textEncoder.encode(part),b=>byteToChar[b]);
      while(seq.length>1){
        let rank=Infinity,pair;
        for(let i=0;i<seq.length-1;i++){
          const r=this.ranks.get(seq[i]+"\0"+seq[i+1]);
          if(r!==undefined&&r<rank){rank=r;pair=[seq[i],seq[i+1]];}
        }
        if(!pair)break;
        const next=[];
        for(let j=0;j<seq.length;j++){
          if(seq[j]===pair[0]&&seq[j+1]===pair[1]){next.push(pair[0]+pair[1]);j++;}
          else next.push(seq[j]);
        }
        seq=next;
      }
      for(const token of seq){const id=this.vocab[token];if(id===undefined)throw Error("Token no reconocido");out.push(id);}
    }
    return out;
  }
  decode(ids){
    const bytes=[];
    for(const id of ids)if(id>=5)for(const c of this.tokens[id]||""){const b=charToByte.get(c);if(b!==undefined)bytes.push(b);}
    return textDecoder.decode(Uint8Array.from(bytes));
  }
}
export function parseSafeTensors(buffer){
  const dv=new DataView(buffer),len=Number(dv.getBigUint64(0,true)),start=8+len;
  if(!Number.isSafeInteger(len)||len<2||start>buffer.byteLength) throw Error("Pesos inválidos");
  const json=JSON.parse(textDecoder.decode(new Uint8Array(buffer,8,len))),weights={};
  for(const [name,spec] of Object.entries(json)){
    if(name==="__metadata__")continue;
    const [a,b]=spec.data_offsets;
    if(spec.dtype!=="F32"||a<0||b<a||start+b>buffer.byteLength||b-a!==spec.shape.reduce((x,y)=>x*y,1)*4)throw Error("Tensor inválido "+name);
    weights[name]=new Float32Array(buffer.slice(start+a,start+b));
  }
  return weights;
}
function linear(x,w,b,out){
  const y=new Float32Array(out),n=x.length;
  for(let j=0;j<out;j++){
    let s=b?b[j]:0,base=j*n;
    for(let i=0;i<n;i++)s+=x[i]*w[base+i];
    y[j]=s;
  }
  return y;
}
function norm(x,w,b){
  let mean=0,varSum=0;
  for(const v of x)mean+=v;mean/=x.length;
  for(const v of x)varSum+=(v-mean)*(v-mean);
  const inv=1/Math.sqrt(varSum/x.length+1e-5);
  return Float32Array.from(x,(v,i)=>(v-mean)*inv*w[i]+b[i]);
}
function erf(x){
  const sign=x<0?-1:1,z=Math.abs(x),t=1/(1+0.3275911*z);
  return sign*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-z*z));
}
function gelu(x){return x*0.5*(1+erf(x/Math.SQRT2));}
export class NexusCPU {
  constructor(config,tokenizer,weights){
    if(config.format!==2)throw Error("Formato de modelo no compatible");
    this.cfg=config.architecture;this.tok=new ByteBPE(tokenizer);this.w=weights;
    const {vocab,width,context,layers}=this.cfg;
    const req={"tokens.weight":vocab*width,"head.weight":vocab*width,"positions.weight":context*width,"norm.weight":width,"norm.bias":width};
    for(let i=0;i<layers;i++){
      const p="blocks."+i+".";
      Object.assign(req,{[p+"norm1.weight"]:width,[p+"norm1.bias"]:width,[p+"norm2.weight"]:width,[p+"norm2.bias"]:width,[p+"attention.qkv.weight"]:3*width*width,[p+"attention.proj.weight"]:width*width,[p+"mlp.0.weight"]:4*width*width,[p+"mlp.0.bias"]:4*width,[p+"mlp.2.weight"]:4*width*width,[p+"mlp.2.bias"]:width});
    }
    for(const [k,n] of Object.entries(req))if(weights[k]?.length!==n)throw Error("Peso incompatible "+k);
    this.reset();
  }
  reset(){this.cache=Array.from({length:this.cfg.layers},()=>({k:[],v:[]}));this.pos=0;}
  step(token){
    const {width:c,heads:h,layers:l,context,vocab}=this.cfg,W=this.w,d=c/h,p=this.pos++;
    if(p>=context||token<0||token>=vocab)throw Error("Contexto inválido");
    let x=Float32Array.from({length:c},(_,i)=>W["tokens.weight"][token*c+i]+W["positions.weight"][p*c+i]);
    for(let layer=0;layer<l;layer++){
      const a="blocks."+layer+".",cache=this.cache[layer];
      const qkv=linear(norm(x,W[a+"norm1.weight"],W[a+"norm1.bias"]),W[a+"attention.qkv.weight"],null,3*c);
      const q=qkv.subarray(0,c),k=qkv.slice(c,2*c),v=qkv.slice(2*c);
      cache.k.push(k);cache.v.push(v);
      const y=new Float32Array(c),n=cache.k.length;
      for(let j=0;j<h;j++){
        const off=j*d,scores=new Float64Array(n);let max=-Infinity;
        for(let t=0;t<n;t++){
          let s=0;for(let i=0;i<d;i++)s+=q[off+i]*cache.k[t][off+i];
          s/=Math.sqrt(d);scores[t]=s;if(s>max)max=s;
        }
        let sum=0;for(let t=0;t<n;t++){scores[t]=Math.exp(scores[t]-max);sum+=scores[t];}
        for(let i=0;i<d;i++){let s=0;for(let t=0;t<n;t++)s+=scores[t]/sum*cache.v[t][off+i];y[off+i]=s;}
      }
      const proj=linear(y,W[a+"attention.proj.weight"],null,c);for(let i=0;i<c;i++)x[i]+=proj[i];
      const hidden=linear(norm(x,W[a+"norm2.weight"],W[a+"norm2.bias"]),W[a+"mlp.0.weight"],W[a+"mlp.0.bias"],4*c);
      for(let i=0;i<hidden.length;i++)hidden[i]=gelu(hidden[i]);
      const ff=linear(hidden,W[a+"mlp.2.weight"],W[a+"mlp.2.bias"],c);for(let i=0;i<c;i++)x[i]+=ff[i];
    }
    return linear(norm(x,W["norm.weight"],W["norm.bias"]),W["head.weight"],null,vocab);
  }
  prompt(message,history=[]){
    const {BOS,USER,EOS,ASSISTANT}=SPECIAL,encode=s=>this.tok.encode(s),c=this.cfg.context;
    const chunks=[];
    for(let i=0;i+1<history.length;i+=2){
      const u=history[i],a=history[i+1];
      if(u.role==="user"&&a.role==="assistant"&&typeof u.content==="string"&&typeof a.content==="string")chunks.push([USER,...encode(u.content),EOS,ASSISTANT,...encode(a.content),EOS]);
    }
    const final=[USER,...encode(message),EOS,ASSISTANT];
    if(final.length+1>c)throw Error("La ventana de contexto es pequeña. Prueba una pregunta más breve.");
    while(1+chunks.reduce((n,ch)=>n+ch.length,0)+final.length>c)chunks.shift();
    return [BOS,...chunks.flat(),...final];
  }
  async generate(message,history=[],onText=()=>{},signal={aborted:false},options={}){
    const seq=this.prompt(message,history),out=[],c=this.cfg.context;
    let logits;this.reset();for(const id of seq)logits=this.step(id);
    for(let n=0;n<80&&!signal.aborted;n++){
      if(n&&seq.length>c){this.reset();for(const id of seq.slice(-c))logits=this.step(id);}
      const seen=new Set(out.slice(-64)),banned=new Set([0,1,3,4]);
      if(out.length>=2){const a=out.at(-2),b=out.at(-1);for(let i=0;i+2<out.length;i++)if(out[i]===a&&out[i+1]===b)banned.add(out[i+2]);}
      let best=-Infinity,next=SPECIAL.EOS,candidates=[];
      for(let i=0;i<logits.length;i++){if(banned.has(i))continue;let score=logits[i];if(seen.has(i))score=score>0?score/1.12:score*1.12;if(score>best){best=score;next=i;}if(options.sample)candidates.push([i,score]);}
      if(options.sample&&candidates.length){candidates.sort((a,b)=>b[1]-a[1]);const top=candidates.slice(0,12),weights=top.map(v=>Math.exp((v[1]-top[0][1])/.65)),total=weights.reduce((a,b)=>a+b,0);let pick=Math.random()*total;for(let j=0;j<weights.length;j++){pick-=weights[j];if(pick<=0){next=top[j][0];break;}}}
      if(next===SPECIAL.EOS)break;
      out.push(next);seq.push(next);onText(this.tok.decode(out));
      if(seq.length<=c)logits=this.step(next);
      if(n%4===0)await new Promise(r=>setTimeout(r,0));
    }
    return this.tok.decode(out).trim();
  }
}
