// Synthetic CLI fixture only for adapter contract/security/error tests.
// No fixture result is shipped or presented to users as model inference.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,writeFile,chmod,rm,truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { IMAGE_MODEL,imageStatus,runImage } from './image.mjs';

test('input errors, unavailable engine and validated/cancellable adapter',async()=>{
 const root=await mkdtemp(join(tmpdir(),'nexus-image-test-'));
 const prior={...process.env};
 try{
  process.env.NEXUS_SD_BINARY=join(root,'does-not-exist');
  process.env.NEXUS_SD_MODEL=join(root,'weights.gguf');
  assert.equal(imageStatus().available,false);
  await assert.rejects(runImage({prompt:'',width:512}),/Describe/);
  await assert.rejects(runImage({prompt:'abc',width:1}),/resolución/);
  await assert.rejects(runImage({prompt:'abc',steps:99}),/Pasos/);
  await assert.rejects(runImage({prompt:'abc',seed:-1}),/Semilla/);
  await assert.rejects(runImage({prompt:'abc'}),/motor local/);
  const stub=join(root,'fixture.mjs');
  // CLI truth: prompt comes only from a private file, not argv. Generate an inert PNG fixture.
  await writeFile(stub,`#!${process.execPath}
import {readFileSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
const args=process.argv.slice(2); const v=k=>args[args.indexOf(k)+1];
const p=readFileSync(v('--prompt-file'),'utf8');
if (args.includes(p)||v('--backend')!=='cpu')process.exit(8);
if(p==='delay'){await new Promise(r=>setTimeout(r,5000));}
if(p==='bad'){writeFileSync(v('-o'),'not png');process.exit(0);}
const w=Number(v('-W')),h=Number(v('-H'));
const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;
const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
const part=(kind,data)=>{const name=Buffer.from(kind),body=Buffer.concat([name,data]),head=Buffer.alloc(4),end=Buffer.alloc(4);head.writeUInt32BE(data.length);end.writeUInt32BE(crc(body));return Buffer.concat([head,body,end]);};
writeFileSync(v('-o'),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),part('IHDR',header),part('IDAT',deflateSync(Buffer.alloc(h*(w*3+1)))),part('IEND',Buffer.alloc(0))]));
`);
  await chmod(stub,0o700);
  process.env.NEXUS_SD_BINARY=stub;
  assert.equal(imageStatus().available,false);
  await writeFile(process.env.NEXUS_SD_MODEL,Buffer.from("GGUF"));
  await truncate(process.env.NEXUS_SD_MODEL,IMAGE_MODEL.sizeBytes); // sparse test-only fixture

  assert.equal(imageStatus().available,true);
  const x=await runImage({prompt:'--looks-like-flag ; echo safe',width:256,height:256,steps:1,seed:100});
  assert.equal(x.model,'stable-diffusion-1.5');
  assert.equal(x.mimeType,'image/png');
  assert.equal(x.seed,100);
  assert.ok(x.data.length>64);
  await assert.rejects(runImage({prompt:'bad',width:256,height:256,steps:1}),/PNG/);
  const a=new AbortController();
  const pending=runImage({prompt:'delay',width:256,height:256,steps:1,signal:a.signal});
  await assert.rejects(runImage({prompt:'conflict',width:256,height:256,steps:1}),/Ya hay/);
  a.abort();
  await assert.rejects(pending,/cancelada/);
  const b=new AbortController();b.abort();
  await assert.rejects(runImage({prompt:'abc',signal:b.signal}),/cancelada/);
  process.env.NEXUS_SD_TIMEOUT_MS='1000';
  await assert.rejects(runImage({prompt:'delay',width:256,height:256,steps:1}),/tiempo máximo/);
  assert.equal(imageStatus().busy,false);
 }finally{
  for (const k of Object.keys(process.env)) if (!(k in prior))delete process.env[k];
  for (const [k,v] of Object.entries(prior)) process.env[k]=v;
  await rm(root,{recursive:true,force:true});
 }
});
