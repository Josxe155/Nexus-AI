# Modelos lingüísticos preentrenados locales

Las etiquetas de producto Nexus 6.1, Galact 1.2 Pro y Nexus Astrion identifican
integraciones de modelos de terceros, **no** pesos entrenados por Nexus.
Se ejecutan con [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT), mediante
el binario nativo `llama-server` en CPU, sin enviar los mensajes a ningún
proveedor externo.

| Etiqueta en Nexus AI | Modelo base | Pesos cuantizados | Licencia |
| --- | --- | --- | --- |
| Nexus 6.1 | [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) ([código fuente de Qwen3](https://github.com/QwenLM/Qwen3)) | [Unsloth Q4_K_M](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf), 2,497,281,120 bytes | Apache-2.0 |
| Galact 1.2 Pro | [Qwen2.5-Coder-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) ([código fuente de Qwen2.5-Coder](https://github.com/QwenLM/Qwen2.5-Coder)) | [Qwen Q4_K_M oficial](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/blob/13fb94bfda8c8cf22497dc57b78f391a9acb426a/qwen2.5-coder-7b-instruct-q4_k_m.gguf), 4,683,073,536 bytes | Apache-2.0 |
| Nexus Astrion | [Qwen3.5-9B](https://huggingface.co/Qwen/Qwen3.5-9B) ([proyecto Qwen](https://github.com/QwenLM/Qwen3.5)) | [Unsloth Q4_K_M](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/blob/3885219b6810b007914f3a7950a8d1b469d598a5/Qwen3.5-9B-Q4_K_M.gguf), 5.680.522.464 bytes, proyector visual F16 opcional 918.166.080 bytes | Apache-2.0 |

Las revisiones, tamaños y hashes de las tres descargas abiertas aparecen en
`llm-models.json`. El descargador comprueba SHA-256 de todos los bytes, no
sobrescribe archivos existentes no verificados y no descarga nada
automáticamente. Los pesos no deben subirse a GitHub ni Firebase Hosting.

## Instalar

Desde la raíz del repositorio (Python 3.12+ para el instalador, Python 3.12+
para descarga; Node.js 24 recomendado):

```sh
python local-models/install-llama.py
python local-models/download-models.py nexus-6-1
# Opcional: modelo especializado de programación
python local-models/download-models.py galact-1-2-pro
node local-models/server.mjs
```

El instalador selecciona los binarios CPU disponibles de la [versión oficial
fijada b13805](https://github.com/ggml-org/llama.cpp/releases/tag/b13805),
comprueba los hashes de la distribución y extrae el motor y sus bibliotecas a
`local-models/bin/llama`. No instala programas globalmente. En Linux x64 se
ha comprobado la descarga/extracción y el arranque del binario. Existen
binarios en esa versión para Linux ARM64, Android ARM64, macOS ARM64 y
Windows x64/ARM64, pero no se ha probado su funcionamiento físico desde
Nexus AI. Si tu plataforma no está cubierta, puedes compilar el motor CPU
desde el repositorio oficial y configurar `LLAMA_SERVER` con la ruta absoluta
del ejecutable. Si deseas guardar los pesos en otro disco, usa
`NEXUS_LLM_MODEL_DIR` (misma ubicación al descargar y al iniciar el servidor).

Nexus Astrion utiliza Qwen3.5-9B, un modelo general de texto y visión (la fuente oficial registra 9.653.104.368 parámetros contando el componente visual). Descarga el modelo por separado:

```sh
python local-models/download-models.py nexus-astrion
# Opcional: habilita comprensión de imagen:
python local-models/download-models.py nexus-astrion --vision-only
```

El motor usa únicamente PNG locales acotados, sin URLs de imágenes externas. El chat utiliza el modo no-thinking y una ventana de contexto ajustada al dispositivo. Astrion Visión experimental usa su proyector F16 verificado cuando se habilita expresamente; nunca se hace pasar un clasificador o un generador de imágenes por un modelo multimodal. Los pesos originales y las conversiones conservan atribución y licencia Apache-2.0.


## Operación

El servidor de inferencia crea un proceso llama-server aislado en
`127.0.0.1` con un puerto y una clave aleatorios, sin GPU, una sola generación
y ventana de contexto limitada. Al completar, cancelar o superar el tiempo
límite, termina dicho proceso. La memoria necesaria depende del dispositivo,
del tamaño de los pesos y del contexto; 4B Q4 necesita varios GiB de RAM y
7B Q4 puede necesitar 5 GiB o más. No se promete que un teléfono concreto
consiga cargar los pesos; el usuario debe tener espacio y RAM suficientes.
El servidor local no es un servicio remoto de Firebase; Hosting conserva la
interfaz y los modelos de mayor tamaño requieren ejecutar el puente local.

## Pruebas

```sh
# Adaptador de protocolo, validaciones, callback SSE y cancelación:
node --test local-models/llm-test.mjs
# Inferencia real CPU (requiere el motor y los pesos verificados):
node local-models/llm-smoke.mjs nexus-6-1
node local-models/llm-smoke.mjs galact-1-2-pro
node local-models/llm-smoke.mjs nexus-astrion
```

Se ha comprobado el flujo real de Qwen3-4B-Instruct-2507 en Linux x64/CPU con
llama.cpp b13805 tras descargar y verificar 2,497,281,120 bytes. La prueba
solicitó únicamente el resultado de 17 + 25, obtuvo `42`, y recibió
2 actualizaciones de texto acumulativo (~12,4 s incluyendo verificación de
integridad y carga; 2 hilos, contexto 1024). Las pruebas de protocolo no
sustituyen la prueba real ni garantizan calidad general de respuesta.

También se verificó por completo el GGUF oficial Qwen2.5-Coder-7B-Instruct
(4,683,073,536 bytes y SHA-256 fijado). En CPU/Linux x64, 2 hilos, contexto 1024,
el modelo generó una función JavaScript válida sin ejecutar el código:

```javascript
function double(x) {
  return x * 2;
}
```

La prueba real recibió 17 actualizaciones acumulativas en 30,1 segundos
(incluyendo verificación, carga y generación). Un arranque inicial falló
mientras coincidían otras pruebas de navegador; la prueba final aislada
funcionó.

### Astrion: comprobación real

`node local-models/astrion-smoke.mjs text` realizó inferencia real con
Qwen3.5-9B Q4_K_M en Linux x64/CPU (2 hilos, contexto 1024). Verificó
5.680.522.464 bytes de pesos y obtuvo correctamente Quito, 133 (19 × 7)
y `def doble(x): return x * 2`. Recibió 43 actualizaciones de texto
acumulativo en 66,3 s, incluida la inicialización. Es una prueba funcional,
no una evaluación exhaustiva de capacidad.

El proyector F16 de 918.166.080 bytes también fue descargado y verificado
por SHA-256. La inferencia visual no finalizó: llama-server terminó antes
de cargar el modelo con el proyector en el equipo CPU de prueba, incluso
al reducir la ventana y los lotes. La interfaz de visión permanece
experimental y desactivada por defecto; no se declara una prueba visual
exitosa. Los usuarios con un equipo adecuado pueden probar
`node local-models/astrion-smoke.mjs vision` y activar voluntariamente
`NEXUS_EXPERIMENTAL_VISION=1` en el puente local.
