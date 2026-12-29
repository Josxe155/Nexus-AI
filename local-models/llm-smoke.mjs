// Opt-in real CPU smoke test; requires verified GGUF + llama-server already installed.
// Does not download, publish, use paid APIs, or execute generated code.
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {modelStatus,runLLM,LLM_MODELS} from './llm.mjs';
const modelId=process.argv[2];
if(!['nexus-6-1','galact-1-2-pro','nexus-astrion'].includes(modelId)){
  console.error('Uso: node local-models/llm-smoke.mjs nexus-6-1|galact-1-2-pro|nexus-astrion');
  process.exit(2);
}
const status=modelStatus(modelId);
if(!status.available)throw new Error(status.reason);
const messages=[{role:'user',content:modelId!=='galact-1-2-pro'
  ?'Responde únicamente con el resultado numérico de 17 + 25, sin explicación.'
  :'Return only JavaScript code, without Markdown: a function named double taking x and returning x times 2.'}];
let updates=0,prior='';
const begin=performance.now();
const answer=await runLLM({modelId,messages,contextSize:1024,maxTokens:modelId==='galact-1-2-pro'?24:24,threads:2,onToken(text){
  assert(text.startsWith(prior),'Token streaming must be cumulative');
  assert(text.length>=prior.length);prior=text;updates++;
}});
assert(updates>0);assert.equal(prior,answer);
const passed=modelId!=='galact-1-2-pro'?/^[\s*]*42[\s*.]*$/.test(answer):/double/.test(answer)&&/\bx\s*\*\s*2\b|\b2\s*\*\s*x\b/.test(answer);
console.log(JSON.stringify({modelId,base:LLM_MODELS[modelId].base,answer,streamUpdates:updates,seconds:Math.round((performance.now()-begin)/100)/10,passed},null,2));
assert(passed,'Salida de la prueba real inesperada.');
