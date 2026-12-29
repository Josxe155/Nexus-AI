/**
 * Nexus Live · local multilingual Whisper Medium transcription.
 * This adapter invokes the locally installed ggml-org/whisper.cpp CPU executable.
 * Neither audio nor transcripts are sent to a remote inference provider.
 */
import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const WHISPER_MEDIUM = Object.freeze({
  id: "whisper-medium",
  name: "Whisper Medium (multilingual)",
  parameters: 769_000_000,
  license: "MIT",
  quantization: "Q5_0",
  bytes: 539_212_467,
  revision: "5359861c739e955e79d9a303bcbc70fb988958b1",
  sha256: "19fea4b380c3a618ec4723c3eef2eb785ffba0d0538cf43f8f235e7b3b34220f",
  source: "https://github.com/ggml-org/whisper.cpp",
  weights: "https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-medium-q5_0.bin",
  filename: "ggml-medium-q5_0.bin",
});

const DEFAULT_MODEL = fileURLToPath(new URL("./weights/" + WHISPER_MEDIUM.filename, import.meta.url));
export const MAX_AUDIO_SECONDS = 600;
export const MAX_AUDIO_BYTES = MAX_AUDIO_SECONDS * 16_000 * 2 + 64_000;
const MAX_OUTPUT_BYTES = 256 * 1024;
let active = false;

function error(message, code) {
  return Object.assign(new Error(message), { code });
}
function abortError() {
  return Object.assign(new Error("La transcripción se canceló."), { name: "AbortError", code: "ABORTED" });
}
function verifyAbort(signal) {
  if (signal?.aborted) throw abortError();
}

/** Validate RIFF/WAVE and re-encode canonical mono PCM instead of forwarding arbitrary chunks. */
export function canonicalVoiceWav(audioBytes) {
  if (!(audioBytes instanceof Uint8Array) || audioBytes.byteLength < 44 || audioBytes.byteLength > MAX_AUDIO_BYTES)
    throw error("Audio inválido o demasiado largo (máximo 10 minutos).", "BAD_AUDIO");
  const b = Buffer.from(audioBytes.buffer, audioBytes.byteOffset, audioBytes.byteLength);
  const fail = () => { throw error("Se requiere WAV PCM de 16 bits, mono, 16 kHz.", "BAD_AUDIO"); };
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.readUInt32LE(4) + 8 !== b.length ||
      b.toString("ascii", 8, 12) !== "WAVE") fail();
  let fmt = null, pcm = null, count = 0, p = 12;
  while (p < b.length) {
    if (++count > 64 || p + 8 > b.length) fail();
    const type = b.toString("ascii", p, p + 4), length = b.readUInt32LE(p + 4);
    const start = p + 8, end = start + length;
    if (end > b.length || end + (length & 1) > b.length) fail();
    if (type === "fmt ") {
      if (fmt !== null || length < 16) fail();
      fmt = b.subarray(start, end);
      if (fmt.readUInt16LE(0) !== 1 || fmt.readUInt16LE(2) !== 1 ||
          fmt.readUInt32LE(4) !== 16_000 || fmt.readUInt32LE(8) !== 32_000 ||
          fmt.readUInt16LE(12) !== 2 || fmt.readUInt16LE(14) !== 16) fail();
    } else if (type === "data") {
      if (pcm !== null || !fmt || !length || (length & 1) ||
          length > MAX_AUDIO_SECONDS * 32_000) fail();
      pcm = b.subarray(start, end);
    }
    p = end + (length & 1);
  }
  if (p !== b.length || !fmt || !pcm) fail();
  const wav = Buffer.alloc(44 + pcm.length);
  wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16_000, 24); wav.writeUInt32LE(32_000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(pcm.length, 40);
  pcm.copy(wav, 44);
  return wav;
}

async function regularFile(path, mode = constants.R_OK, min = 1) {
  try { const s = await stat(path); await access(path, mode); return s.isFile() && s.size >= min; }
  catch { return false; }
}
async function findBinary(binary) {
  if (typeof binary !== "string" || !binary.trim() || binary.includes("\0")) return null;
  const directories = binary.includes("/") || binary.includes("\\") || isAbsolute(binary)
    ? [""] : String(process.env.PATH || "").split(delimiter).filter(Boolean);
  const suffixes = process.platform === "win32" && !/\.exe$/i.test(binary) ? [".exe", ""] : [""];
  for (const dir of directories) for (const suffix of suffixes) {
    const candidate = resolve(dir, binary + suffix);
    if (await regularFile(candidate, constants.X_OK)) return candidate;
  }
  return null;
}

function configured(opts = {}) {
  const binary = opts.binary ?? process.env.NEXUS_WHISPER_BIN ?? "whisper-cli";
  const modelPath = resolve(opts.modelPath ?? process.env.NEXUS_WHISPER_MODEL ?? DEFAULT_MODEL);
  return { binary, modelPath };
}

/** Only process-local environment/configuration should supply binary and model paths. */
export async function voiceStatus(opts = {}) {
  const cfg = configured(opts);
  const [binary, weights] = await Promise.all([
    findBinary(cfg.binary), regularFile(cfg.modelPath),
  ]);
  return {
    id: WHISPER_MEDIUM.id, model: WHISPER_MEDIUM.name, ready: Boolean(binary && weights),
    executable: Boolean(binary), weights, source: WHISPER_MEDIUM.source
  };
}

/** Safely spawn whisper-cli with bound arguments and deterministic cancellation. */
function invoke(binary, args, { signal, timeoutMs, cwd }) {
  return new Promise((done, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    let child, stopReason, hardKill, timer;
    let settled = false;
    const settle = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer); clearTimeout(hardKill);
      signal?.removeEventListener("abort", cancel);
      err ? reject(err) : done();
    };
    const stop = (reason) => {
      if (settled || stopReason) return;
      stopReason = reason;
      child?.kill("SIGTERM");
      hardKill = setTimeout(() => {
        child?.kill("SIGKILL");
      }, 2000);
      hardKill.unref?.();
    };
    const cancel = () => stop(abortError());
    try {
      child = spawn(binary, args, {
        cwd, shell: false, windowsHide: true, stdio: "ignore",
      });
    } catch { settle(error("No se pudo iniciar Whisper local.", "VOICE_EXEC")); return; }
    child.once("error", () => settle(stopReason ?? error("No se pudo iniciar Whisper local.", "VOICE_EXEC")));
    child.once("close", code => settle(stopReason ?? (code === 0 ? undefined :
      error("Whisper no pudo completar la transcripción.", "VOICE_EXEC"))));
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();
    timer = setTimeout(() => stop(error("Tiempo máximo de transcripción agotado.", "VOICE_TIMEOUT")), timeoutMs);
    timer.unref?.();
  });
}

/**
 * Accept 16 kHz PCM mono signed 16-bit WAV and return actual text.
 * Default language Spanish; use "auto" for automatic language detection.
 * Paths/threads/timeouts are trusted server options, never client-supplied commands.
 */
export async function runVoice({
  audioBytes, signal, language = "es", binary, modelPath, threads = 2, timeoutMs = 20 * 60_000
} = {}) {
  verifyAbort(signal);
  if (typeof language !== "string" || !/^(auto|[a-z]{2,3})$/.test(language))
    throw error("Idioma no válido.", "BAD_LANGUAGE");
  if (!Number.isInteger(threads) || threads < 1 || threads > 4) throw error("Hilos fuera de rango.", "BAD_CONFIG");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 20 * 60_000)
    throw error("Tiempo fuera de rango.", "BAD_CONFIG");
  const wav = canonicalVoiceWav(audioBytes);
  if (active) throw error("Hay una transcripción en curso.", "VOICE_BUSY");
  active = true;
  let temporary;
  try {
    const cfg = configured({ binary, modelPath });
    const exe = await findBinary(cfg.binary);
    if (!exe || !await regularFile(cfg.modelPath))
      throw error("Whisper Medium no está instalado. Consulta la guía del motor local.", "VOICE_UNAVAILABLE");
    verifyAbort(signal);
    temporary = await mkdtemp(join(tmpdir(), "nexus-whisper-"));
    const input = join(temporary, "audio.wav"), output = join(temporary, "transcript");
    await writeFile(input, wav, { mode: 0o600 });
    await invoke(exe, [
      "--model", cfg.modelPath, "--file", input, "--language", language,
      "--threads", String(threads), "--no-gpu", "--no-timestamps",
      "--output-txt", "--output-file", output,
    ], { signal, timeoutMs, cwd: temporary });
    verifyAbort(signal);
    const resultPath = output + ".txt";
    const result = await stat(resultPath).catch(() => null);
    if (!result?.isFile() || result.size > MAX_OUTPUT_BYTES)
      throw error("Whisper no generó una salida de texto válida.", "VOICE_OUTPUT");
    const text = (await readFile(resultPath, "utf8")).trim();
    verifyAbort(signal);
    return { text, model: WHISPER_MEDIUM.id, language };
  } finally {
    active = false;
    if (temporary) await rm(temporary, { recursive: true, force: true }).catch(() => {});
  }
}
