# Nexus Live · transcripción con Whisper Medium

Nexus AI puede utilizar un modelo de voz preentrenado real de **769 millones de parámetros**: Whisper Medium multilingüe, cuantizado Q5_0 (539 212 467 bytes). Es reconocimiento y transcripción de audio, no un modelo conversacional, sintetizador de voz ni una llamada en tiempo real. El procesamiento se ejecuta en el CPU del dispositivo que ejecuta el motor local; no se envía el audio a una API de inferencia.

## Instalación explícita

1. Desde la raíz del repositorio: `python3 local-models/download-voice.py`. Esta descarga de 539 MB no ocurre automáticamente al abrir Nexus AI. El instalador comprueba tamaño y SHA-256 y no sobrescribe pesos existentes. Los pesos no se deben añadir a Git ni Firebase Hosting.
2. Instalar `whisper-cli` de la publicación oficial [whisper.cpp v1.8.7](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.8.7), adecuada al sistema y arquitectura. Para Ubuntu x64, el archivo oficial `whisper-bin-ubuntu-x64.tar.gz` tiene SHA-256 `c7d73f9fd2f007d8a5dca7f63c57e88d394b0c5e08eee761d5c07b3c003f6ea8`. Comprobar la publicación y la suma antes de extraer. No usar compilaciones CUDA; el adaptador pasa `--no-gpu`.
   - Alternativa: clonar [el repositorio del motor](https://github.com/ggml-org/whisper.cpp), usar el commit `48f628a84833905ee4a0658ee6d4a5c915ce1997` (v1.8.7) y compilar según la guía oficial (`cmake -S . -B build`, `cmake --build build --config Release -j 2`). En Android se necesita compilar para el sistema nativo (por ejemplo, entorno local Termux compatible); las compilaciones Ubuntu no son ejecutables de Android. No hay promesa de compatibilidad con todos los móviles.
3. Añadir el ejecutable al PATH o establecer `NEXUS_WHISPER_BIN=/ruta/a/whisper-cli` (Windows: establecer entorno correspondiente y usar whisper-cli.exe). La ruta predeterminada del peso es `local-models/weights/ggml-medium-q5_0.bin`; se puede indicar una ubicación alternativa mediante `NEXUS_WHISPER_MODEL` desde el entorno del servidor. Usar únicamente los pesos oficiales verificados, nunca una ruta proporcionada por un cliente HTTP.
4. Iniciar el motor local mediante las instrucciones generales de Nexus AI. Los requisitos de RAM y tiempo dependen del hardware. Se necesita Node.js 18+ para ejecutar el adaptador.

## API del adaptador (servidor local)

```js
import { runVoice, voiceStatus } from "./local-models/voice.mjs";
import { readFile } from "node:fs/promises";
console.log(await voiceStatus());
const result = await runVoice({
  audioBytes: await readFile("grabacion.wav"), // WAV PCM 16-bit, 16 kHz, mono
  language: "es", // también "auto" o código de idioma compatible con Whisper
  signal: new AbortController().signal,
});
console.log(result.text);
```

El audio PCM puede durar como máximo diez minutos. Se valida el contenedor, se crea un WAV canónico temporal y se ejecuta el binario mediante argumentos separados sin shell. Los archivos temporales se eliminan al finalizar; hay límite de tiempo y cancelación. Se ejecuta una sola transcripción a la vez con dos hilos CPU por defecto. Un resultado vacío sigue siendo vacío. La ruta del modelo y binario son configuración de administrador local, no opciones de una solicitud web.

Para convertir un archivo con FFmpeg local (sin enviar a Internet):
```sh
ffmpeg -i grabacion.webm -vn -ar 16000 -ac 1 -c:a pcm_s16le grabacion.wav
```

## Fuentes y atribución

- Modelo original: [openai/whisper](https://github.com/openai/whisper), licencia MIT; [openai/whisper-medium](https://huggingface.co/openai/whisper-medium), multilingüe.
- Motor: [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp), MIT.
- Peso convertido: [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp/blob/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-medium-q5_0.bin), revisión `5359861c739e955e79d9a303bcbc70fb988958b1`, SHA-256 `19fea4b380c3a618ec4723c3eef2eb785ffba0d0538cf43f8f235e7b3b34220f`.
- Pruebas de validación, límites, cancelación y gestión de errores: `node --test local-models/voice.test.mjs`. Incluyen un ejecutable simulado para verificar el contrato del proceso; no sustituyen una prueba real de inferencia.

No se incluyen pesos de terceros en el repositorio Nexus AI ni se afirma que sean modelos entrenados por Nexus.

### Comprobación real del motor

El binario oficial v1.8.7 Linux x64 y los 539 212 467 bytes de pesos Q5_0 fueron descargados y verificados mediante SHA-256. Se ejecutó `runVoice` (no un proceso simulado) sobre [samples/jfk.wav](https://github.com/ggml-org/whisper.cpp/blob/48f628a84833905ee4a0658ee6d4a5c915ce1997/samples/jfk.wav) del repositorio oficial, PCM mono 16 kHz. En dos hilos CPU produjo transcripción correcta del discurso de 11 segundos en aproximadamente 32,6 segundos. No se ha medido aún la precisión de transcripción oral en español ni en teléfonos físicos. La comprobación se puede reproducir así:

```sh
# con el ejecutable y el peso ya verificados por separado:
NEXUS_WHISPER_BIN=/ruta/whisper-cli NEXUS_WHISPER_MODEL=/ruta/ggml-medium-q5_0.bin \
  node local-models/voice-smoke.mjs /ruta/muestras/jfk.wav
```
