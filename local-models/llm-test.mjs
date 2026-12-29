import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {LLM_MODELS,modelStatus,runLLM} from './llm.mjs';

// Protocol tests: a disposable stub only validates the wrapper. It is NOT a
// model, not a proof of GGUF inference, and is never shipped as runtime.
const dir=mkdtempSync(join(tmpdir(),'nexus-llm-protocol-'));
const fake=join(dir,'llama-fixture');
const dummy=join(dir,'nexus-meta.gguf');
// Minimal synthetic metadata solely for wrapper tests (not actual weights).
const sparse=Buffer.alloc(1_048_576);
function encodeU32(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;}
function encodeU64(n){const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;}
function encodeString(s){const b=Buffer.from(s);return Buffer.concat([encodeU64(b.length),b]);}
const metadata={'general.architecture':'llama','general.name':'Llama 3.1 8B Instruct',
  'llama.block_count':32,'llama.embedding_length':4096,'llama.attention.head_count':32,
  'llama.attention.head_count_kv':8,'llama.context_length':131072};
function fixtureMetadata(fields){
  return Buffer.concat([Buffer.from('GGUF'),encodeU32(3),encodeU64(0),encodeU64(Object.keys(fields).length),...Object.entries(fields).map(([k,v])=>Buffer.concat([encodeString(k),encodeU32(typeof v==='string'?8:4),typeof v==='string'?encodeString(v):encodeU32(v)]))]);
}
fixtureMetadata(metadata).copy(sparse);writeFileSync(dummy,sparse);
writeFileSync(fake,`#!/usr/bin/env node
const http=require('node:http'),assert=require('node:assert/strict');
const args=process.argv.slice(2); const value=k=>args[args.indexOf(k)+1];
assert.equal(value('--host'),'127.0.0.1'); assert.equal(value('--n-gpu-layers'),'0');
assert.match(value('--api-key'),/^[a-f0-9]{64}$/);
http.createServer((req,res)=>{
  if(req.headers.authorization!=='Bearer '+value('--api-key')){res.writeHead(401);res.end();return;}
  if(req.url==='/health'){res.setHeader('content-type','application/json');res.end(JSON.stringify({status:'ok'}));return;}
  if(req.url!=='/v1/chat/completions'){res.writeHead(404);res.end();return;}
  let body='';req.on('data',buf=>body+=buf);req.on('end',()=>{
    const q=JSON.parse(body);
    assert.equal(q.model,'nexus-meta');assert.equal(q.stream,true);assert.equal(q.max_tokens,10);
    res.writeHead(200,{'content-type':'text/event-stream'});
    const event=(content)=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\\n\\n';
    res.write(event('Hola'));
    if(q.messages.at(-1).content==='esperar')return;
    setTimeout(()=>res.end(event(' mundo')+'data: [DONE]\\r\\n\\r\\n'),20);
  });
}).listen(Number(value('--port')),'127.0.0.1');`);
chmodSync(fake,0o700);
const options={modelId:'nexus-meta',modelDir:dir,binary:fake,maxTokens:10,startupTimeoutMs:5000,generationTimeoutMs:5000,threads:1};
test('catalog and missing-file states',()=>{
  assert.equal(LLM_MODELS['nexus-6-1'].parameters,4_000_000_000);
  assert.equal(LLM_MODELS['nexus-6-1'].size,2497281120);
  assert.equal(LLM_MODELS['galact-1-2-pro'].size,4683073536);
  assert.equal(modelStatus('nexus-6-1',{modelDir:dir,binary:fake}).available,false);
  assert.equal(modelStatus('unknown',{modelDir:dir,binary:fake}).available,false);
  assert.equal(modelStatus('nexus-meta',{modelDir:dir,binary:fake}).available,true);
  const corrupted=Buffer.alloc(sparse.length);fixtureMetadata({...metadata,'general.architecture':'qwen2'}).copy(corrupted);
  writeFileSync(dummy,corrupted);
  assert.equal(modelStatus('nexus-meta',{modelDir:dir,binary:fake}).available,false);
  writeFileSync(dummy,sparse);
});
test('local SSE cumulative callbacks, schema, and cancellation',async()=>{
  const seen=[];
  assert.equal(await runLLM({...options,messages:[{role:'user',content:'Hola'}],onToken:text=>seen.push(text)}),'Hola mundo');
  assert.deepEqual(seen,['Hola','Hola mundo']);
  await assert.rejects(runLLM({...options,messages:[{role:'assistant',content:'invalid'}]}),/terminar/);
  const controller=new AbortController();
  await assert.rejects(runLLM({...options,signal:controller.signal,messages:[{role:'user',content:'esperar'}],onToken:()=>controller.abort()}),e=>e.name==='AbortError');
  // After cancellation, the next request can start and finish.
  assert.equal(await runLLM({...options,messages:[{role:'user',content:'Hola'}]}),'Hola mundo');
});
test.after(()=>rmSync(dir,{recursive:true,force:true}));
