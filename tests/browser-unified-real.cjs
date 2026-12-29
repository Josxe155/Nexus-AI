// Opt-in actual browser CPU smoke. Requires the two complete pinned GGUF files
// in NEXUS_GGUF_DIR, the static build and Playwright. No inference API.
const {chromium}=require("playwright"),fs=require("node:fs"),path=require("node:path"),http=require("node:http"),assert=require("node:assert/strict"),crypto=require("node:crypto"),os=require("node:os");
const root=path.resolve(__dirname,"../dist-firebase"),weights=process.env.NEXUS_GGUF_DIR&&path.resolve(process.env.NEXUS_GGUF_DIR);
if(!weights)throw Error("Configura NEXUS_GGUF_DIR con los pesos completos.");
(async()=>{
 const {UNIFIED}=await import("../browser/unified-config.mjs");
 for(const file of UNIFIED.files){const p=path.join(weights,file.name);assert.equal(fs.statSync(p).size,file.size);const hash=crypto.createHash("sha256");for await(const b of fs.createReadStream(p))hash.update(b);assert.equal(hash.digest("hex"),file.sha256);}
 const page=`<!doctype html><title>Nexus real smoke</title><script type="module">
 const w=new Worker("./unified-worker.mjs",{type:"module"});window.events=[];w.onmessage=async e=>{events.push(e.data);if(e.data.type==="ready")w.postMessage({type:"ask",id:1,message:"Responde únicamente en una palabra: ¿Cuál es la capital de Ecuador?",history:[]});if(e.data.type==="done"&&e.data.id===1){const canvas=new OffscreenCanvas(256,256),ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,256,256);ctx.fillStyle="#f00";ctx.beginPath();ctx.arc(128,128,80,0,Math.PI*2);ctx.fill();w.postMessage({type:"ask",id:2,message:"¿Qué forma y color tiene la figura central? Responde brevemente en español.",image:await canvas.convertToBlob({type:"image/png"})});}};w.postMessage({type:"load"});</script>`;
 const source=fs.readFileSync(path.join(root,"unified-config.mjs"),"utf8").replace(/export const modelURL=file=>[^;]+;/,"export const modelURL=file=>new URL('/weights/'+file,location.href).href;");
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");
  if(u.pathname==="/"){res.writeHead(200,{"Content-Type":"text/html"});return res.end(page);}
  if(u.pathname==="/unified-config.mjs"){res.writeHead(200,{"Content-Type":"text/javascript"});return res.end(source);}
  const parent=u.pathname.startsWith("/weights/")?weights:root,file=path.join(parent,u.pathname.startsWith("/weights/")?u.pathname.slice(9):u.pathname);
  if(!file.startsWith(parent+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  const st=fs.statSync(file),mime={".mjs":"text/javascript",".wasm":"application/wasm"}[path.extname(file)]||"application/octet-stream";
  let headers={"Content-Type":mime,"Accept-Ranges":"bytes",ETag:'"'+st.size+'"',"Content-Length":st.size},start=0,end=st.size-1,code=200;
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);if(range){start=+range[1];end=range[2]?Math.min(+range[2],st.size-1):st.size-1;code=206;headers["Content-Range"]="bytes "+start+"-"+end+"/"+st.size;headers["Content-Length"]=end-start+1;}
  res.writeHead(code,headers);if(req.method==="HEAD")return res.end();fs.createReadStream(file,{start,end}).pipe(res);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const profile=fs.mkdtempSync(path.join(process.env.NEXUS_TEST_PROFILE_ROOT||os.tmpdir(),"nexus-real-"));
 let browser;
 try{
  browser=await chromium.launchPersistentContext(profile,{headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--disable-webgpu"]});
  const p=browser.pages()[0],start=Date.now();await p.goto("http://127.0.0.1:"+server.address().port);await p.waitForFunction(()=>events?.some(e=>e.type==="error"||(e.type==="done"&&e.id===2)),{},{timeout:900000});const result=await p.evaluate(()=>events.filter(e=>!["progress","token"].includes(e.type)));
  console.log(JSON.stringify({seconds:(Date.now()-start)/1000,result},null,2));
  assert(result.some(e=>e.type==="done"&&e.id===1&&/quito/i.test(e.answer)));
  assert(result.some(e=>e.type==="done"&&e.id===2&&/círculo|circulo|disco|redond/i.test(e.answer)&&/roj[oa]/i.test(e.answer)));
 }finally{await browser?.close();server.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
