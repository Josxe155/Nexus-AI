// Real local text-to-image inference using stable-diffusion.cpp CPU CLI.
// Stable Diffusion 1.5 weights are obtained separately; no paid API or simulated image.
import { spawn } from 'node:child_process';
import { constants, accessSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
export const IMAGE_MODEL = Object.freeze({
  id: 'stable-diffusion-1.5',
  name: 'Stable Diffusion 1.5 · CPU',
  model: 'second-state/stable-diffusion-v1-5-GGUF',
  revision: '031b5f5df991f511b3f5fa8fed6d99048ababb69',
  weightFile: 'stable-diffusion-v1-5-pruned-emaonly-Q4_0.gguf',
  sizeBytes: 1566768416,
  sha256: 'b8944e9fe0b69b36ae1b5bb0185b3a7b8ef14347fe0fa9af6c64c4829022261f',
  license: 'CreativeML Open RAIL-M (weight usage restrictions apply)',
  source: 'https://github.com/leejet/stable-diffusion.cpp',
  engine: 'master-1352-400a530',
  engineCommit: '400a53052b71177602590abfb33f8a39829d7d0a',
  weights: 'https://huggingface.co/second-state/stable-diffusion-v1-5-GGUF'
});
const binary = () => resolve(process.env.NEXUS_SD_BINARY || join(ROOT, 'bin', process.platform === 'win32' ? 'sd-cli.exe' : 'sd-cli'));
const weight = () => resolve(process.env.NEXUS_SD_MODEL || join(ROOT, 'weights', IMAGE_MODEL.weightFile));
const threads = () => {
  const n = Number(process.env.NEXUS_SD_THREADS || 2);
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n : 2;
};
const timeoutMs = () => {
  const n = Number(process.env.NEXUS_SD_TIMEOUT_MS || 900000);
  return Number.isInteger(n) && n >= 1000 && n <= 3600000 ? n : 900000;
};
let active = false;

export function imageStatus() {
  try {
    if (!statSync(binary()).isFile()) throw Error('Ejecutable sd-cli ausente.');
    accessSync(binary(), process.platform === 'win32' ? constants.R_OK : constants.R_OK | constants.X_OK);
  } catch {
    return { available: false, model: IMAGE_MODEL.id, reason: 'Falta el motor local sd-cli. Consulta local-models/IMAGE.md.' };
  }
  try {
    if (!statSync(weight()).isFile() || statSync(weight()).size !== IMAGE_MODEL.sizeBytes) throw Error('Pesos ausentes, incompatibles o incompletos.');
    accessSync(weight(), constants.R_OK);
    const fd=openSync(weight(),'r');
    try {
      const magic=Buffer.alloc(4);
      if (readSync(fd,magic,0,4,0)!==4 || magic.toString('ascii')!=='GGUF') throw Error('Formato incorrecto.');
    } finally { closeSync(fd); }
  } catch {
    return { available: false, model: IMAGE_MODEL.id, reason: 'Faltan los pesos locales del modelo. Consulta local-models/IMAGE.md.' };
  }
  return { available: true, model: IMAGE_MODEL.id, busy: active };
}

function validate({prompt, negativePrompt, width, height, steps, seed}) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000 || prompt.includes('\0')) throw Error('Describe la imagen en 1–2000 caracteres.');
  if (typeof negativePrompt !== 'string' || negativePrompt.length > 1000 || negativePrompt.includes('\0')) throw Error('Texto negativo no válido.');
  if (![width, height].every(x => Number.isInteger(x) && x >= 256 && x <= 768 && x % 64 === 0) || width * height > 512 * 768) throw Error('La resolución debe ser 256–768 px, múltiplo de 64, con hasta 393216 píxeles.');
  if (!Number.isInteger(steps) || steps < 1 || steps > 40) throw Error('Pasos válidos: 1–40.');
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) throw Error('Semilla no válida.');
}
function inspectPng(data, width, height) {
  // Bound output size before reading; then verify PNG signature, IHDR, dimensions and IEND.
  const png = Buffer.from([137,80,78,71,13,10,26,10]);
  if (data.length < 45 || !data.subarray(0,8).equals(png)
      || data.readUInt32BE(8) !== 13 || data.toString('ascii',12,16) !== 'IHDR'
      || data.readUInt32BE(16) !== width || data.readUInt32BE(20) !== height) throw Error('El modelo no produjo un PNG válido.');
  let offset=8, idat=false, iend=false;
  while (offset + 12 <= data.length) {
    const size=data.readUInt32BE(offset), kind=data.toString('ascii',offset+4,offset+8);
    if (size > data.length-offset-12) throw Error('PNG incompleto.');
    offset += size + 12;
    if (kind==='IDAT' && size>0) idat=true;
    if (kind==='IEND') { iend=size===0 && idat && offset===data.length; break; }
  }
  if (!iend) throw Error('PNG incompleto.');
}

function invoke(args, signal) {
  return new Promise((resolveJob, rejectJob) => {
    if (signal?.aborted) return rejectJob(Error('Generación cancelada.'));
    // No shell interpolation; all paths are set by local configuration, never by an HTTP request.
    const env = {...process.env};
    // Weight and executable must be installed locally. Do not forward bearer secrets.
    for (const name of Object.keys(env)) {
      if (/TOKEN|PASSWORD|SECRET|API_KEY|CREDENTIAL|AUTHORIZATION/i.test(name)) delete env[name];
    }
    const child = spawn(binary(), args, { shell:false, cwd:dirname(binary()), env, stdio:['ignore','ignore','ignore'], windowsHide:true });
    let reason=null, escalation;
    const stop = msg => {
      if (reason) return;
      reason=Error(msg);
      child.kill('SIGTERM');
      escalation=setTimeout(() => child.kill('SIGKILL'),2500);
      escalation.unref?.();
    };
    const onAbort=()=>stop('Generación cancelada.');
    signal?.addEventListener('abort',onAbort,{once:true});
    const timer=setTimeout(()=>stop('La generación superó el tiempo máximo. Prueba menos pasos o menor resolución.'),timeoutMs());
    timer.unref?.();
    const cleanup=()=>{ clearTimeout(timer); clearTimeout(escalation); signal?.removeEventListener('abort',onAbort); };
    child.on('error',()=>{ cleanup(); rejectJob(reason || Error('No fue posible iniciar el motor local sd-cli.')); });
    child.on('close',code=>{ cleanup(); if(reason) rejectJob(reason); else if(code===0) resolveJob(); else rejectJob(Error('Stable Diffusion terminó con error. Comprueba el modelo y la memoria disponible.')); });
    // Cover any abort racing with listener installation.
    if (signal?.aborted) onAbort();
  });
}

/** Generate genuine pixel output. Returns a Node Buffer, never a remote URL. */
export async function runImage({prompt, negativePrompt='', width=512, height=512, steps=20, seed=randomInt(0,2147483648), signal}={}) {
  validate({prompt,negativePrompt,width,height,steps,seed});
  const status=imageStatus();
  if (!status.available) throw Error(status.reason);
  if (signal?.aborted) throw Error('Generación cancelada.');
  if (active) throw Error('Ya hay una imagen en generación. Espera o cancela primero.');
  active=true;
  let work;
  try {
    work=await mkdtemp(join(tmpdir(),'nexus-sd-'));
    const output=join(work,'image.png');
    const positive=join(work,'prompt.txt'), negative=join(work,'negative.txt');
    await writeFile(positive,prompt.trim(),{mode:0o600});
    await writeFile(negative,negativePrompt,{mode:0o600});
    const args=['-m',weight(),'--prompt-file',positive,'--negative-prompt-file',negative,'--backend','cpu','--rng','cpu','-W',String(width),'-H',String(height),'--steps',String(steps),'--seed',String(seed),'-t',String(threads()),'-o',output];
    await invoke(args,signal);
    const info=await stat(output);
    if (!info.isFile() || info.size>8388608) throw Error('Resultado del modelo ausente o demasiado grande.');
    const data=await readFile(output);
    inspectPng(data,width,height);
    return {mimeType:'image/png',data,seed,width,height,model:IMAGE_MODEL.id};
  } finally {
    active=false;
    if (work) await rm(work,{recursive:true,force:true});
  }
}
