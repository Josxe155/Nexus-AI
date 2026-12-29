import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,rmSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {LLM_MODELS,modelStatus,validateImageBytes} from './llm.mjs';

// Exact wrapper code copied into an isolated fixture with a tiny, pinned fake
// GGUF manifest. No fixture model, weight, or override is used in production.
const dir=mkdtempSync(join(tmpdir(),'nexus-llm-protocol-'));
const fake=join(dir,'llama-fixture'),dummy=join(dir,'fixture.gguf'),proj=join(dir,'projector.gguf');
const sparse=Buffer.alloc(1_048_576);Buffer.from("GGUF").copy(sparse);writeFileSync(dummy,sparse);writeFileSync(proj,sparse);
const sha256=createHash("sha256").update(sparse).digest("hex");
copyFileSync(fileURLToPath(new URL("./llm.mjs",import.meta.url)),join(dir,"llm.mjs"));
writeFileSync(join(dir,"llm-models.json"),JSON.stringify({"nexus-astrion":{filename:"fixture.gguf",size:sparse.length,sha256,disableThinking:true,vision:{filename:"projector.gguf",size:sparse.length,sha256}}}));
const fixture=await import(pathToFileURL(join(dir,"llm.mjs")).href);
const PNG=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iWc8AAAAASUVORK5CYII=","base64");
writeFileSync(fake,`#!/usr/bin/env node
const http=require('node:http'),assert=require('node:assert/strict');
const args=process.argv.slice(2); const value=k=>args[args.indexOf(k)+1];
assert.equal(value('--host'),'127.0.0.1'); assert.equal(value('--n-gpu-layers'),'0');
assert.match(value('--api-key'),/^[a-f0-9]{64}$/);
assert.equal(JSON.parse(value('--chat-template-kwargs')).enable_thinking,false);
http.createServer((req,res)=>{
 if(req.headers.authorization!=='Bearer '+value('--api-key')){res.writeHead(401);res.end();return;}
 if(req.url==='/health'){res.setHeader('content-type','application/json');res.end(JSON.stringify({status:'ok'}));return;}
 if(req.url!=='/v1/chat/completions'){res.writeHead(404);res.end();return;}
 let body='';req.on('data',buf=>body+=buf);req.on('end',()=>{
  const q=JSON.parse(body);assert.equal(q.model,'nexus-astrion');assert.equal(q.stream,true);assert.equal(q.max_tokens,10);
  const last=q.messages.at(-1).content;
  if(Array.isArray(last)){assert(args.includes('--mmproj'));assert(args.includes('--no-mmproj-offload'));assert.equal(last[0].type,'text');assert.match(last[1].image_url.url,/^data:image\\/png;base64,/);}
  res.writeHead(200,{'content-type':'text/event-stream'});
  const event=content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\\n\\n';
  res.write(event('Hola'));
  if(last==='esperar')return;
  setTimeout(()=>res.end(event(' mundo')+'data: [DONE]\\r\\n\\r\\n'),20);
 });
}).listen(Number(value('--port')),'127.0.0.1');`);
chmodSync(fake,0o700);
const options={modelId:'nexus-astrion',modelDir:dir,binary:fake,maxTokens:10,startupTimeoutMs:5000,generationTimeoutMs:5000,threads:1};
test('real catalog, missing-file states and bounded PNG validation',()=>{
 assert.equal(LLM_MODELS['nexus-6-1'].parameters,4_000_000_000);
 assert.equal(LLM_MODELS['galact-1-2-pro'].size,4683073536);
 assert.equal(LLM_MODELS['nexus-astrion'].parameters,9653104368);
 assert.equal(LLM_MODELS['nexus-astrion'].size,5680522464);
 assert.equal(Object.keys(LLM_MODELS).length,3);
 assert.equal(modelStatus('nexus-astrion',{modelDir:dir,binary:fake}).available,false);
 assert.equal(fixture.modelStatus('nexus-astrion',{modelDir:dir,binary:fake}).available,true);
 assert.equal(fixture.visionStatus('nexus-astrion',{modelDir:dir,binary:fake}).available,true);
 assert.deepEqual(validateImageBytes(PNG),PNG);
 assert.throws(()=>validateImageBytes(Buffer.from('not an image')),/PNG/);
 const bad=Buffer.from(PNG);bad.writeUInt32BE(100000,16);assert.throws(()=>validateImageBytes(bad),/768/);
});
test('local SSE, image payload, pinned hashes, cancellation and restart',async()=>{
 const seen=[];
 assert.equal(await fixture.runLLM({...options,messages:[{role:'user',content:'Hola'}],onToken:text=>seen.push(text)}),'Hola mundo');
 assert.deepEqual(seen,['Hola','Hola mundo']);
 assert.equal(await fixture.runLLM({...options,imageBytes:PNG,messages:[{role:'user',content:'Describe esta imagen'}]}),'Hola mundo');
 await assert.rejects(fixture.runLLM({...options,messages:[{role:'assistant',content:'invalid'}]}),/terminar/);
 const controller=new AbortController();
 await assert.rejects(fixture.runLLM({...options,signal:controller.signal,messages:[{role:'user',content:'esperar'}],onToken:()=>controller.abort()}),e=>e.name==='AbortError');
 assert.equal(await fixture.runLLM({...options,messages:[{role:'user',content:'Hola'}]}),'Hola mundo');
 const corrupted=Buffer.from(sparse);corrupted[corrupted.length-1]=1;writeFileSync(dummy,corrupted);
 await assert.rejects(fixture.runLLM({...options,messages:[{role:'user',content:'Hola'}]}),/SHA-256/);
});
test.after(()=>rmSync(dir,{recursive:true,force:true}));
