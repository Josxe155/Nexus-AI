# Nexus Vision Mini v1 — ilustraciones neuronales pequeñas

Modelo generativo condicional propio: una red densa de 145.472 parámetros aprendió a producir una imagen monocroma de 32×32 a partir de cuatro categorías y cinco variables latentes continuas. Fue inicializada aleatoriamente y entrenada con CPU/NumPy, sin pesos preentrenados, sin APIs de IA y sin imágenes de terceros. Sus 4.096 ejemplos fueron creados por un rasterizador original (montañas, planetas anillados, mar con velero y formas geométricas); hay 256 ejemplos de prueba generados con otra semilla. Las cinco paletas son un posprocesamiento determinista, no colores aprendidos por el modelo.

**Alcance:** ilustraciones de pixel art restringidas a esas cuatro categorías, con variaciones reproducibles mediante semillas. No genera fotografías, personajes, imágenes de texto libre, ni arte de alta resolución. Ampliar de 32×32 a 512×512 no agrega información.

## Reproducir

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python research/train_vision_mini.py --steps 12000
node tests/vision-mini.mjs
```

Requiere NumPy y Pillow; no requiere Torch. El script exporta matrices cuantizadas int8 en JSON Base64 (195.220 bytes), evaluación y ejemplos de paridad JS. También genera dos cuadrículas PNG de inspección en `/tmp`.

## Evaluación

* MSE de predicción cuantizada sobre 256 ejemplos retenidos: 0,0016881.
* MSE del promedio de cada categoría de entrenamiento: 0,0143698; reducción relativa del 88,25%.
* Comparación con promedio de categorías: las 256 salidas se acercaron más al promedio de su propia clase que al de las otras; es una medida limitada de diferenciación, no una métrica de calidad fotográfica ni reconocimiento de objetos.
* Los resultados muestran variación entre semillas y paridad numérica Python/JavaScript.

El checkpoint permite probar la primera etapa de una IA visual propia y liviana; no debe confundirse con un modelo de difusión generalista.

## Navegador

Servir `browser/vision-mini.mjs` y copiar solamente `model.json` a `vision/model.json` junto a los módulos publicados. No precargar los pesos; llamar `loadVisionMini()` al pulsar el control de generación. Pasar una categoría de `VISION_CATEGORIES`, una semilla entera de 0 a 4294967295 y una paleta válida a `model.render(canvas, options)`. El proceso es local, de solo CPU. No requiere enviar consultas o imágenes a servidores.
