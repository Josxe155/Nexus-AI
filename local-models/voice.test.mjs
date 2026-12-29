import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalVoiceWav, runVoice, voiceStatus, WHISPER_MEDIUM } from "./voice.mjs";

function wav(samples=1600) {
  const b = Buffer.alloc(44 + samples * 2);
  b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(samples * 2, 40);
  return b;
}

test("WAV PCM validado y normalizado", () => {
  const original = wav();
  original.writeInt16LE(12345, 50);
  assert.deepEqual(canonicalVoiceWav(original), original);
  const withPadding = Buffer.concat([original, Buffer.from("JUNK\x01\x00\x00\x00X\x00","binary")]);
  withPadding.writeUInt32LE(withPadding.length - 8, 4);
  assert.deepEqual(canonicalVoiceWav(withPadding), original);
});
test("WAV malformados, estéreo y límites rechazados", () => {
  for (const mutate of [
    b => b.write("NOTW",8),
    b => b.writeUInt16LE(2,22),
    b => b.writeUInt16LE(32,34),
    b => b.writeUInt32LE(44100,24),
    b => b.writeUInt32LE(0,40),
    b => b.writeUInt32LE(0xffffffff,40),
    b => b.writeUInt32LE(1,40),
    b => b.writeUInt32LE(1,4)
  ]) {
    const input=wav();
    mutate(input);
    assert.throws(()=>canonicalVoiceWav(input),{code:"BAD_AUDIO"});
  }
  assert.throws(()=>canonicalVoiceWav(Buffer.alloc(43)), {code:"BAD_AUDIO"});
  assert.throws(()=>canonicalVoiceWav("no"), {code:"BAD_AUDIO"});
});

test("adaptador: comando explícito CPU, entrada y salida; cancelación y diagnóstico", {skip:process.platform === "win32"}, async () => {
  const dir=await mkdtemp(join(tmpdir(),"nexus-voice-test-"));
  const binary=join(dir,"fake whisper-cli"), modelPath=join(dir,"model with spaces.bin");
  const data=wav();
  try {
    await writeFile(modelPath,"fixture-model");
    const setup = code => writeFile(binary,"#!/usr/bin/env node\n"+code,{mode:0o700});
    await setup(`
      const assert=require('node:assert/strict');
      const fs=require('node:fs');
      const args=process.argv.slice(2);
      assert(args.includes('--no-gpu')); assert(args.includes('--no-timestamps'));
      assert.equal(args[args.indexOf('--language')+1],'es');
      assert.equal(args[args.indexOf('--threads')+1],'2');
      assert.equal(fs.readFileSync(args[args.indexOf('--model')+1],'utf8'),'fixture-model');
      const wav=fs.readFileSync(args[args.indexOf('--file')+1]);
      assert.equal(wav.toString('ascii',8,12),'WAVE');
      fs.writeFileSync(args[args.indexOf('--output-file')+1]+'.txt','   Hola, Nexus.  ');
    `);
    assert.deepEqual(await voiceStatus({binary,modelPath}),{
      id:"whisper-medium", model:WHISPER_MEDIUM.name, ready:true, executable:true, weights:true, source:WHISPER_MEDIUM.source
    });
    assert.deepEqual(await runVoice({audioBytes:data,binary,modelPath}),{
      text:"Hola, Nexus.",model:"whisper-medium",language:"es"
    });
    assert.equal((await voiceStatus({binary,modelPath:modelPath+".missing"})).ready,false);
    await assert.rejects(runVoice({audioBytes:data,binary,modelPath:modelPath+".missing"}),{code:"VOICE_UNAVAILABLE"});
    await assert.rejects(runVoice({audioBytes:data,binary,modelPath,language:"--translate"}),{code:"BAD_LANGUAGE"});
    await assert.rejects(runVoice({audioBytes:data,binary,modelPath,threads:100}),{code:"BAD_CONFIG"});
    await setup("setInterval(()=>{},1000);");
    const abort = new AbortController();
    const work = runVoice({audioBytes:data,binary,modelPath,signal:abort.signal});
    await assert.rejects(runVoice({audioBytes:data,binary,modelPath}),{code:"VOICE_BUSY"});
    setTimeout(()=>abort.abort(),150);
    await assert.rejects(work,{name:"AbortError"});
    await assert.rejects(runVoice({audioBytes:data,binary,modelPath,timeoutMs:150}),{code:"VOICE_TIMEOUT"});
    await setup("process.exit(3);");
    await assert.rejects(runVoice({audioBytes:data,binary,modelPath}),{code:"VOICE_EXEC"});
    await setup("process.exit(0);");
    await assert.rejects(runVoice({audioBytes:data,binary,modelPath}),{code:"VOICE_OUTPUT"});
    await setup(`const a=process.argv;require('node:fs').writeFileSync(a[a.indexOf('--output-file')+1]+'.txt','');`);
    // Empty output is explicitly empty, not a fabricated transcription.
    assert.equal((await runVoice({audioBytes:data,binary,modelPath})).text,"");
  } finally { await rm(dir,{recursive:true,force:true}); }
});
