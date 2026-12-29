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
