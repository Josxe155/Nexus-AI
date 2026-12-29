# Nexus AI · modelos preentrenados locales (web v20)

Esta integración añade perfiles nuevos, sin reemplazar Nexus Mini, ni cambiar Firebase, las reglas de acceso o el historial. **Nexus 6.1, Galact y Nexus Meta son nombres de perfiles de Nexus, no declaraciones de entrenamiento propio.** Los pesos pertenecen a los modelos base identificados abajo.

## Catálogo y procedencia

| Perfil | Modelo y proyecto oficial | Pesos locales |
| --- | --- | --- |
| Nexus 6.1 | [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507), [Qwen3 en GitHub](https://github.com/QwenLM/Qwen3) | Q4_K_M · 2,50 GB · Apache-2.0 |
| Galact 1.2 Pro | [Qwen2.5-Coder-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct), [Qwen2.5-Coder en GitHub](https://github.com/QwenLM/Qwen2.5-Coder) | Q4_K_M · 4,68 GB · Apache-2.0 |
| Nexus Meta | [Llama 3.1 8B Instruct](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct), [repositorio oficial](https://github.com/meta-llama/llama-models) | GGUF aportado por el usuario · [licencia de Meta](https://www.llama.com/llama-downloads/) |
| Nexus Vision Pro | [Stable Diffusion 1.5](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5) · [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) | 1,57 GB · CreativeML Open RAIL-M |
| Nexus Live · Whisper | [Whisper Medium](https://huggingface.co/openai/whisper-medium), [whisper.cpp](https://github.com/ggml-org/whisper.cpp), [Whisper original](https://github.com/openai/whisper) | 539 MB · Q5_0 · MIT |

Nexus también conserva sus dos modelos entrenados desde cero, Nexus Mini y Nexus Vision Mini. Los enlaces anteriores apuntan al origen real; ninguna API de inferencia externa ni credencial de pago interviene. Los motores son software independiente; consultar las condiciones de cada peso y su licencia antes de instalarlo.

## Instalación: texto y programación

Requisitos: Node.js 22+, Python 3.12+, espacio disponible (al menos 3 GB para Nexus 6.1 o 6 GB para Galact; recomendamos más espacio y RAM que el tamaño del modelo). Linux x64 verificado; los instaladores fijan paquetes oficiales disponibles para otras arquitecturas, pero no se probaron físicamente.

Desde el equipo donde ejecutarás Nexus:

```sh
git clone https://github.com/Josxe155/Nexus-AI.git
cd Nexus-AI
python3 scripts/build_firebase.py
python3 local-models/install-llama.py
python3 local-models/download-models.py nexus-6-1
# Opcional: modelo especializado en código, 4,68 GB adicionales:
python3 local-models/download-models.py galact-1-2-pro
node local-models/server.mjs
```

En Android con Termux y ARM64, instala Python, Node.js y Git con el gestor de paquetes de Termux; el instalador intentará elegir el binario oficial Android ARM64 si esa plataforma es reconocida. No hay garantía de compatibilidad ni memoria suficiente en cada teléfono. Si el binario oficial no funciona, compila el motor siguiendo la documentación de [llama.cpp b13805](https://github.com/ggml-org/llama.cpp/releases/tag/b13805) y configura `LLAMA_SERVER` con la ruta del ejecutable. No uses compilaciones de Ubuntu en Android. El proceso debe seguir activo mientras generas.

La descarga es explícita, nunca ocurre al abrir la página. El instalador verifica el tamaño y SHA-256 antes de publicar el archivo local; el motor vuelve a verificar los pesos antes de ejecutar. Para descargar ambos modelos usa `python3 local-models/download-models.py all`. El archivo [llm-models.json](./llm-models.json) incluye repositorios, revisiones, hashes y licencias exactos. El servidor usa llama.cpp nativo en CPU (sin capas GPU) y la plantilla de chat real del GGUF.

**Meta:** acepta personalmente las condiciones de Meta y obtiene legalmente un GGUF de Llama 3.1 8B Instruct. Colócalo en `local-models/weights/nexus-meta.gguf`. No automatizamos ni eludimos la aceptación de licencias, y ese modelo permanece indisponible hasta que exista un peso válido. El adaptador comprueba la arquitectura y metadatos compatibles con Llama 3.1 8B; dichos metadatos no prueban criptográficamente el origen. No se ha probado una inferencia con ese archivo específico.

## Imagen y voz

- [Stable Diffusion en CPU](./IMAGE.md): para Linux x64, `python3 local-models/install-image.py --accept-model-license` únicamente tras leer y aceptar CreativeML Open RAIL-M. Otros sistemas requieren instalar/compilar su propio ejecutable y configurar rutas. Permite crear una imagen de 512 × 512 desde texto con 20 pasos; el tiempo varía.
- [Whisper Medium](./VOICE.md): `python3 local-models/download-voice.py`, instala el binario oficial whisper.cpp v1.8.7 y configura `NEXUS_WHISPER_BIN` si no está en PATH. Permite transcribir archivos de audio (hasta 90 segundos desde la web actual), con detección automática de idioma; no es por sí solo una conversación de voz permanente.

Las tres familias ejecutan un único trabajo simultáneo para proteger la memoria. No publicamos los GB de pesos en GitHub ni Firebase Hosting, ni cargamos todos los modelos al inicio.

## Conectar la página

1. Inicia el motor con `node local-models/server.mjs` en el dispositivo. El programa escucha únicamente en 127.0.0.1:8766 y muestra una clave de emparejamiento aleatoria. Conserva la terminal abierta.
2. Abre [Nexus AI](https://nexus-ia-web.web.app/) **en ese mismo dispositivo**, selecciona el nombre del modelo arriba y pega la clave en «Motor local». Si el navegador solicita permiso para acceder a la red local, autorízalo para Nexus. La clave no se escribe en Firebase, no se guarda en los chats ni en el historial. Al recargar puedes necesitar emparejar nuevamente.
3. Solo se habilita un modelo cuando el ejecutable y su peso están disponibles. Selecciónalo y envía una consulta. Para imágenes o audio elige Nexus Vision Pro o Nexus Live · Whisper en el selector.
4. Si tu navegador impide conexiones de una página HTTPS a la red local, abre `http://127.0.0.1:8766/` en el mismo dispositivo: ofrece la misma web compilada en modo invitado y prueba local del motor. Firebase Auth se mantiene disponible exclusivamente en la página oficial, no se simula en localhost.

El servidor no se expone a una IP pública, no acepta peticiones de otros orígenes web, requiere un token aleatorio, limita tamaños/formatos y termina procesos al cancelar o cerrar la conexión. No acepta rutas o comandos del cliente. Las consultas no salen del dispositivo por inferencia; si el usuario habilitó expresamente la sincronización de chats de Firebase, su historial seguirá sincronizándose como en v19. Los contenidos de voz e imágenes no se suben a Firebase.

## Pruebas

- `node --test local-models/server.test.mjs local-models/llm-test.mjs local-models/image.test.mjs local-models/voice.test.mjs`
- Reprueba la UI con `python3 scripts/build_firebase.py` y Playwright: `node tests/browser-local-models.cjs`, `node tests/browser-model-cors.cjs` (usan adaptadores de prueba para comprobar el protocolo, selector y acceso desde HTTPS al motor loopback).
- Inferencia real reproducible: `node local-models/llm-smoke.mjs nexus-6-1`, `node local-models/llm-smoke.mjs galact-1-2-pro` con los respectivos pesos, y las pruebas descritas en IMAGE.md y VOICE.md.

Comprobado en CPU Linux x64: Nexus 6.1 respondió «42» a 17 + 25 mediante llama.cpp y «Quito» a una pregunta de capital usando Chromium a 390 px → servidor local → Qwen 4B (13,68 s); Galact 1.2 Pro (Qwen2.5-Coder 7B, Q4_K_M) generó una función JavaScript correcta `function double(x) { return x * 2; }` en 30,1 s con 17 actualizaciones de escritura; Whisper Medium transcribió una muestra oficial de 11 s (32,6 s); Stable Diffusion produjo PNG real 256 × 256 en prueba de dos pasos y 33,5 s (prueba de funcionamiento, no de calidad visual normal). El motor de Galact necesita memoria suficiente: un primer arranque durante pruebas paralelas no terminó, y la ejecución aislada sí completó la inferencia. No se afirma rendimiento ni compatibilidad de equipos físicos; los tests de UI con adaptadores simulados no equivalen a inferencia real.
