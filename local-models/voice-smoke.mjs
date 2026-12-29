import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runVoice, voiceStatus } from "./voice.mjs";

const [file] = process.argv.slice(2);
if (!file) throw new Error("Uso: node local-models/voice-smoke.mjs /ruta/samples/jfk.wav");
const status = await voiceStatus();
assert(status.ready, "Necesitas el ejecutable oficial y pesos Medium Q5_0 instalados.");
const start=performance.now();
const answer=await runVoice({audioBytes:await readFile(file),language:"en",threads:2});
assert(/ask not what your country can do for you/.test(answer.text.replace(/[,.!?]/g,"").toLowerCase()),
       "El audio oficial JFK no se transcribió conforme a la frase esperada.");
console.log(JSON.stringify({model:answer.model,language:answer.language,seconds:(performance.now()-start)/1000,passed:true}));
