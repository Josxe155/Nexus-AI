---
title: Nexus AI
emoji: 🧠
colorFrom: blue
colorTo: gray
sdk: gradio
sdk_version: 6.34.0
python_version: "3.12"
app_file: app.py
pinned: false
---

# Nexus AI

**Primera edición experimental 0.1.0**: modelo compacto entrenado desde cero solo en CPU, orientado a saludos, identidad, ejercicios básicos y preguntas muy sencillas. No es un asistente general. Los resultados de preguntas vistas y no vistas se documentan por separado; la investigación v2 continúa.

Prototipo experimental de un modelo de lenguaje propio, en español, con arquitectura Transformer autoregresiva, pesos inicializados aleatoriamente y entrenamiento real en Python/PyTorch. No llama a APIs de proveedores de IA. La interfaz usa Gradio.

## Estado

El conjunto de demostración es pequeño y original; no es un modelo de propósito general, no garantiza respuestas correctas y no está a nivel de un LLM comercial. El código puede ampliar el contexto o la red para futuras versiones y reanudar el entrenamiento desde pesos guardados.

## Entrenamiento

```bash
pip install -r requirements.txt
python train.py --data data/demo.jsonl --steps 300 --output models/nexus-demo
python -m unittest discover -s tests -v
python app.py
```

Para un entorno Kaggle o Colab, selecciona GPU cuando esté disponible, importa este repositorio y ejecuta el entrenamiento en el cuaderno. El script detecta CUDA automáticamente; usa `--device cpu` si no hay GPU. Guardar la carpeta del modelo periódicamente en el almacenamiento permitido por la plataforma. Reiniciar con `--resume models/nexus-demo` y un nuevo directorio `--output`; se conservan pesos, pero no el optimizador.

## Datos

JSONL: cada línea contiene `{"user":"pregunta","assistant":"respuesta"}`. Usar datos de creación propia o con licencias compatibles; no incluir mensajes, claves, archivos privados ni datos personales. Aumentar la longitud de contexto si los pares no caben. Mantener un conjunto de validación separado por pregunta.

## Gradio / Hugging Face

Crear un Space Gradio si la cuenta ofrece cómputo gratuito, sin contratar almacenamiento. Subir `app.py`, `nexus_ai/`, `requirements.txt`, README y el checkpoint de prueba `models/nexus-demo/{config.json,model.safetensors}`. Los pesos se pueden versionar por separado en un repositorio de modelos. La interfaz avisa cuando no hay checkpoint y no simula respuestas. Producción con cuotas y acceso controlado; no usar el prototipo como servicio crítico.

Para publicar desde GitHub, crear exclusivamente el secreto de Actions `HF_TOKEN` con permiso de escritura al Space `Josue155/Nexus-AI` y ejecutar manualmente el workflow «Publicar Nexus AI en Hugging Face». No guardar el token en archivos ni compartirlo por chat.

## Segunda arquitectura: Nexus AI v2

Nexus AI v2 añade un tokenizador byte-BPE entrenado desde cero, Transformer causal ampliado, preentrenamiento con documentos públicos en español y ajuste de instrucciones sobre conversaciones licenciadas. Todos los pesos son propios, no se llama a un modelo existente. Consulta [DATA_SOURCES.md](DATA_SOURCES.md) y `reports/` para procedencia y resultados.

```bash
python prepare_corpus.py --wiki 500 --chat 800
python train_lm.py --context 192 --width 128 --layers 4 --vocab 4096 --pretrain-steps 600 --sft-steps 250 --batch 6 --device cpu
python evaluate_lm.py --model models/nexus-v2/selected
python app.py
```

Para más cómputo utiliza [el cuaderno para Kaggle/Colab](notebooks/nexus-ai-gpu.ipynb). Los entornos gratuitos tienen cuotas y disponibilidad variable. No se usan Spaces ZeroGPU como trabajo continuo de entrenamiento. Mantener los archivos del corpus y sus manifiestos fuera del repositorio público; guardar los checkpoints y atribuciones autorizados antes de desconectarse. El piloto no es un asistente de propósito general y no debe publicarse como definitivo.

Las versiones de propósito general solo se activan tras aprobar la evaluación y revisión humana; la versión inicial 0.1 experimental fue autorizada expresamente como demostración limitada. Los prototipos de investigación v2 se guardan en `prototype-research`. La interfaz acepta pesos v2 (*models/nexus-v2/selected*) y v1 mediante `NEXUS_MODEL_DIR`. El proceso manual distingue la edición inicial limitada de una versión de propósito general.

## Reproducir el primer modelo público

```bash
python train_mini.py --steps 1800
python app.py
```

La primera edición tiene pesos propios y un tokenizador BPE entrenado sobre ejemplos originales. El criterio de publicar como experimento no equivale a aprobar la puerta de calidad de v2. Los checkpoints definitivos siguen sujetos a la evaluación general.

El entrenamiento de la edición 0.1 se hizo exclusivamente en CPU. El Space existente está configurado en la modalidad gratuita ZeroGPU; su servidor utiliza la GPU temporal únicamente para inferencia dentro de la cuota gratuita. La aplicación local conserva la ruta CPU. No se contrata hardware de pago.

## Nexus AI Web — herramientas (revisión 15)

La versión de Firebase Hosting conserva el inicio de sesión persistente y el procesamiento local.
Abre **Más** o el botón **+** del chat para acceder a:

- **Canvas**: editor de documentos Markdown, vista previa, formato, búsqueda, deshacer y exportación.
- **Nexus Code**: JavaScript aislado con límite de tiempo, formateo JSON, vista estática HTML y exportación. Sin shell, acceso a repositorios ni red desde el ejecutor.
- **Resúmenes**: selección extractiva de frases, en español, desde conversaciones y documentos de texto. No utiliza un modelo generativo para resumir.
- **Imágenes**: creación local de gráficos personalizables y exportación PNG. No es un modelo de imagen por texto.
- **Next**: conversación de voz por turnos si el navegador ofrece reconocimiento y síntesis locales; captura de pantalla iniciada por el usuario para vista previa local. No transmite, graba ni interpreta visualmente la pantalla.
- **Complementos**: accesos y consultas públicas por acción explícita. No se solicitan contraseñas; las conexiones privadas necesitan autorización y configuración específica.
- **API y desarrolladores**: [API local autenticada](api/README.md), ejecutable con Node.js y el checkpoint propio. Genera una clave privada efímera y escucha solo en loopback. Firebase Hosting es estático y no proporciona el endpoint de inferencia.

Estas mejoras son herramientas reales; el checkpoint experimental 0.1 no cambió. Los candidatos entrenados desde cero con CPU se conservan separados porque no superaron las evaluaciones generales.

## Nexus AI Web — revisión 17

Identidad original (Nexus N y favicon), iconos vectoriales, tema negro/grafito con
acento brasa, animaciones respetuosas de la reducción de movimiento y
visualización progresiva de los tokens que realmente produce el modelo. No
simula una deliberación ni añade esperas artificiales.

### Modelos propios

- **Nexus Mini**: modelo conversacional actual, 203.968 parámetros. El modo
  Creativo cambia el método de muestreo del mismo checkpoint, no es otro modelo.
- **Nexus Codex**: entorno de programación local ya disponible. El experimento
  lingüístico especializado [Galact/Codex CPU](research/codex-cpu-report.json),
  entrenado desde cero con 218.496 parámetros y 700 pasos, no superó las pruebas:
  13/70 exactas y 0/10 operaciones inéditas. No se publica ese checkpoint.
- **Nexus 6.1** y **Galact 1.2 Pro** son proyectos no seleccionables hasta
  disponer de pesos que superen la evaluación. No se conectan modelos externos.
- **Nexus Vision Mini**: red neuronal condicional de 145.472 parámetros, 12.000
  pasos en CPU, 4.096 ejemplos sintéticos originales y 256 retenidos. En este
  conjunto sintético su error cuadrático cuantizado fue 0,001688 frente a
  0,014370 de la media por clase. Cuatro familias de ilustraciones de 32×32,
  ampliación y colorización posteriores en el dispositivo. No es generación
  fotográfica ni interpretación general de texto. Los pesos solo se descargan
  al pedir una ilustración; [evaluación](models/vision-mini/evaluation.json).

### Nexus Live

La conversación por turnos usa reconocimiento y síntesis locales disponibles en
el navegador. Cada llamada permite habilitar explícitamente la continuación
mientras la página permanece activa en segundo plano. Cerrar, suspender,
cambiar de cuenta o revocar permisos detiene la llamada. No se garantiza
funcionamiento con pantalla bloqueada o navegador suspendido. La captura es
una vista previa local; no transmite ni analiza la pantalla.

## Inicio web (revisión 17)


Desde un chat vacío, **Escribir** abre Canvas, **Resumir** permite adjuntar texto, **Programar** abre Nexus Codex y **Diseñar** abre el creador de gráficos. Las preguntas de ejemplo se pueden ocultar en Configuración. Debajo del chat se muestra cuándo está listo el modelo local.

Para probar la web, ejecuta `python scripts/build_firebase.py` y luego `python -m http.server 8000 --bind 127.0.0.1 --directory dist-firebase`. Abre http://127.0.0.1:8000/. El acceso con cuenta requiere Firebase Hosting. Consulta [FIREBASE.md](FIREBASE.md) para publicar.

## Nexus AI Web v18

El botón **Dot** (Ctrl + K o ⌘ + K) abre el asistente de herramientas. Dot toma los primeros 250 caracteres del borrador y sugiere una de nueve herramientas. Puedes cambiar la consulta, abrir la sugerencia con Enter o cerrar con Escape. Todo se calcula localmente. Las sugerencias pueden equivocarse. El texto de la consulta no se copia al editor elegido.

Dot usa un clasificador por centroides TF-IDF de trigramas de caracteres entrenado con 64 ejemplos en español. Para regenerar los pesos, ejecuta `python scripts/train_dot.py`. El chat sigue usando Nexus Mini experimental. Dot no genera respuestas de propósito general.

En **Nexus Codex**, «Abrir archivo» importa hasta 30 000 caracteres como borrador local. La importación no ejecuta el contenido. Ctrl + Enter o ⌘ + Enter acciona el botón de ejecución del editor según el lenguaje seleccionado.

Pruebas desde la raíz con Playwright y Chromium disponibles:

```sh
node tests/dot.mjs
python scripts/build_firebase.py
CHROMIUM_PATH=/usr/bin/chromium node tests/dot-browser.cjs
```

## Modelos preentrenados avanzados (web v21)

La web conserva Nexus Mini y añade perfiles opcionales Nexus 6.1 (Qwen3 4B), Galact 1.2 Pro (Qwen2.5-Coder 7B), Nexus Astrion (Qwen3.5-9B general y multimodal, con proyector de análisis de imágenes opcional), Nexus Vision Pro (Stable Diffusion) y Nexus Live · Whisper Medium. Utilizan motores CPU locales; sus pesos se instalan por separado. [Guía de instalación, fuentes y licencias](local-models/README.md).

## Nexus AI Web v22: un modelo principal, sin motor instalado

La aplicación web usa una sola identidad y un solo modelo multimodal de conversación: Qwen3.5-4B (4.659.865.088 parámetros contando visión), preentrenado por Qwen, licencia Apache-2.0. La conversión GGUF Q4_K_M y el proyector F16 provienen de [Unsloth](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/tree/e87f176479d0855a907a41277aca2f8ee7a09523). Sus revisiones, tamaños y SHA-256 están en `browser/unified-config.mjs`.

La página aloja Wllama 4.1.0 y WebAssembly verificados al compilar. El navegador descarga los pesos (~3,41 GB) desde la revisión fijada, los guarda en OPFS, y realiza la inferencia CPU en un worker. La descarga comienza automáticamente con caché existente, autorización anterior o condiciones apropiadas de red/almacenamiento. En móvil con conexión desconocida, ahorro de datos o espacio insuficiente se muestra el tamaño y la opción de preparar el modelo; no se fuerza una descarga de varios GB. Al regresar se reutilizan los archivos en el mismo navegador mientras no se borren los datos. La inferencia no utiliza una API de IA externa.

La interfaz mantiene las herramientas de código, Canvas, voz y el generador visual existente como funciones auxiliares. Qwen3.5-4B produce texto y comprende imágenes; no es un modelo de difusión generador de imágenes, ni por sí solo un servicio de llamadas, navegación o integraciones. Las imágenes de análisis se reducen localmente y no se suben ni guardan en el historial. Firebase Auth y la sincronización siguen funcionando como antes. El antiguo motor nativo y sus modelos siguen en el repositorio para compatibilidad/experimentos, pero ya no se ofrecen como selector principal.

Primera carga y generación pueden tardar varios minutos. Se requiere un navegador moderno con WebAssembly, espacio libre y RAM suficiente; no se garantiza que todos los teléfonos puedan cargar el modelo. La ventana y resolución de imagen son acotadas para controlar recursos. La política de descarga y las pruebas de interfaz se verifican con `node tests/unified-policy.mjs` y `node tests/browser-unified.cjs` (estas últimas usan un worker de prueba). La inferencia real CPU es reproducible con `NEXUS_GGUF_DIR=/ruta/a/pesos NEXUS_TEST_PROFILE_ROOT=/ruta/con/espacio node tests/browser-unified-real.cjs`. El runner verifica los hash de los pesos y sirve el mismo worker con un origen local de prueba, sin una API de inferencia. Los tests históricos del selector de modelos nativos describen v21, no el flujo unificado de v22.

**Resultado comprobado:** Chromium/Linux x64, CPU sin WebGPU (1 hilo, contexto 1024) descargó y cargó los 3.413.361.504 bytes de pesos validados por SHA-256, respondió «Quito» y describió una imagen sintética como «La figura central es un círculo de color rojo». Primera carga y ambas inferencias: 135,2 segundos. En la misma sesión de almacenamiento OPFS, reabrir el navegador detectó ambos archivos, cargó el modelo en 7,9 segundos y transfirió **0 bytes de pesos**. La conexión CDN/Hugging Face admite CORS y lecturas parciales. Son pruebas funcionales reales, no benchmarks de calidad general ni una comprobación en un celular físico.
