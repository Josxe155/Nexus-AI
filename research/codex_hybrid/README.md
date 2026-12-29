# Nexus Codex Hybrid CPU — investigación, no publicación de producto

Alternativa reproducible al experimento Transformer Codex. Es un clasificador
multiclase entrenado desde cero (matriz y sesgos inicializados a cero) sobre
frases originales en español, con 20 intenciones simples y una categoría de
rechazo. Usa características hash de palabras y n-gramas de caracteres; extrae
un nombre de función ASCII explícito y válido y sintetiza una función de una
sola expresión mediante plantillas revisables. No es un LLM, no es Galact Pro
y no puede programar libremente. No ejecuta las respuestas.

## Reproducir

Requisitos: Python 3.10+ y NumPy. Desde la raíz del repositorio:

    OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python research/codex_hybrid/train.py

Los conjuntos de entrenamiento, calibración y evaluación se congelaron en
`data.py` antes del ajuste; la función verifica que no tengan frases
normalizadas idénticas. El umbral de aceptación se elige exclusivamente con el
conjunto de calibración. La evaluación final contiene nuevas formulaciones,
nombres nuevos y tareas fuera del alcance. Los 40 ejemplos de código históricos
son un conjunto comparativo del ensayo anterior, no datos de entrenamiento de
este clasificador. Se comparan los AST contra las funciones esperadas sin
ejecutarlas. El modelo inicializa todos sus parámetros desde cero
determinísticamente.

## Resultado

- 43.029 parámetros, 214 frases de entrenamiento, 64 de calibración y 100 finales.
- 22/60 exactas de las solicitudes válidas finales; rechazó 37/40 desconocidas.
- No entregó una función equivocada para las solicitudes conocidas: rechazó las
  otras 38. Sí aceptó incorrectamente tres solicitudes desconocidas (por
  ejemplo, pidió sumar solo números impares pero devolvió la suma de todos).
- En los 40 ejemplos históricos de código, 22/40 exactos frente a 13/40 del
  Transformer previo; rechazó 9/10 operaciones históricas fuera de alcance.
- Rechazó 11/11 identificadores no válidos en el pequeño conjunto de seguridad.
- Puerta de calidad fijada antes de evaluar: ≥80% exactitud conocida, ≥90%
  rechazo de desconocidas, ≥30/40 histórico, ≥9/10 rechazo histórico, 11/11
  identificadores. **No la superó.**

No se guardaron ni publicaron pesos. El informe contiene los resultados por
solicitud. No se modificaron Nexus AI Web v17, los modelos de producción ni su
despliegue de Firebase. El código de este ensayo está en una rama de investigación.
