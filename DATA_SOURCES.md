# Datos y procedencia de Nexus AI

El proyecto entrena **todos los pesos y el tokenizador** desde una inicialización aleatoria. No usa pesos preentrenados ni un proveedor de inferencia.

- Español enciclopédico: [wikimedia/wikipedia, configuración 20231101.es](https://huggingface.co/datasets/wikimedia/wikipedia/tree/main/20231101.es). La ficha identifica las licencias CC BY-SA 3.0/GFDL (según los textos), sus autores son los colaboradores de Wikipedia: conserva los enlaces de atribución por documento en `reports/pilot-wikipedia-attribution.jsonl`. Se normalizó y recortó texto para el piloto; no se redistribuye el corpus en este repositorio. [Información de licencia](https://dumps.wikimedia.org/legal.html).
- Conversación: [bertin-project/oasst2_es_instruct_hf](https://huggingface.co/datasets/bertin-project/oasst2_es_instruct_hf), derivado de [OpenAssistant/oasst2](https://huggingface.co/datasets/OpenAssistant/oasst2), Apache-2.0. Se deduplican preguntas, se ignoran instrucciones de sistema y se filtran ejemplos por idioma, longitud, y patrones de riesgo/PII. El registro de procedencia está en `reports/pilot-chat-attribution.jsonl`. Los filtros no garantizan que el corpus o el modelo sean seguros.
- `data/demo.jsonl`: ejemplos originales de prueba y aritmética generada por reglas.

Se separa la validación de preentrenamiento por documento y la validación SFT por pregunta antes de entrenar el tokenizador. Una coincidencia de palabras en el evaluador no demuestra comprensión ni seguridad. No se autoriza desplegar un checkpoint como asistente fiable si no supera el cribado y una revisión humana independiente.
