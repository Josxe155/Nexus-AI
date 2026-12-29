# Modelos lingüísticos preentrenados locales

Las etiquetas de producto Nexus 6.1, Galact 1.2 Pro y Nexus Meta identifican
integraciones de modelos de terceros, **no** pesos entrenados por Nexus.
Se ejecutan con [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT), mediante
el binario nativo `llama-server` en CPU, sin enviar los mensajes a ningún
proveedor externo.

| Etiqueta en Nexus AI | Modelo base | Pesos cuantizados | Licencia |
| --- | --- | --- | --- |
| Nexus 6.1 | [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) ([código fuente de Qwen3](https://github.com/QwenLM/Qwen3)) | [Unsloth Q4_K_M](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf), 2,497,281,120 bytes | Apache-2.0 |
| Galact 1.2 Pro | [Qwen2.5-Coder-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) ([código fuente de Qwen2.5-Coder](https://github.com/QwenLM/Qwen2.5-Coder)) | [Qwen Q4_K_M oficial](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/blob/13fb94bfda8c8cf22497dc57b78f391a9acb426a/qwen2.5-coder-7b-instruct-q4_k_m.gguf), 4,683,073,536 bytes | Apache-2.0 |
| Nexus Meta | [Meta Llama 3.1 8B Instruct](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct) ([código](https://github.com/meta-llama/llama-models)) | GGUF aportado legítimamente por el usuario como `nexus-meta.gguf`; no se descarga ni se distribuye | Llama 3.1 Community License |

Las revisiones, tamaños y hashes de las dos descargas abiertas aparecen en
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

Nexus Meta requiere obtener los pesos en virtud de la licencia del usuario,
incluyendo los requisitos de uso de Meta; no se hace ningún intento de acceder
a los pesos restringidos. No se garantizan las características de un GGUF
suministrado por el usuario: se comprueba la identidad indicada por metadatos
GGUF (arquitectura Llama, configuración 8B, contexto 3.1, nombre Instruct),
pero los metadatos son modificables y no prueban criptográficamente que se trate
de los pesos originales. No uses archivos de
fuentes desconocidas.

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
funcionó. No se ha verificado inferencia de Llama 3.1 8B porque requiere que
el usuario aporte pesos legítimamente obtenidos.
