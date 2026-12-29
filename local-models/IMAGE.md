# Nexus AI · generación local de imágenes con un modelo preentrenado

**Modelo:** Stable Diffusion 1.5, checkpoint completo convertido/quantizado a GGUF Q4_0 (1.566.768.416 bytes). Es un modelo de difusión real, no Nexus Vision Mini ni un generador de gráficos procedurales. Fue creado por terceros, no entrenado por Nexus.

- Motor: [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp), MIT, commit `400a53052b71177602590abfb33f8a39829d7d0a` / [release CPU](https://github.com/leejet/stable-diffusion.cpp/releases/tag/master-1352-400a530).
- Pesos: [second-state/stable-diffusion-v1-5-GGUF](https://huggingface.co/second-state/stable-diffusion-v1-5-GGUF/tree/031b5f5df991f511b3f5fa8fed6d99048ababb69), licencia **CreativeML Open RAIL-M**, con condiciones y restricciones de uso. [Modelo base](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5).
- SHA-256 de los pesos: `b8944e9fe0b69b36ae1b5bb0185b3a7b8ef14347fe0fa9af6c64c4829022261f`.
- SHA-256 del paquete oficial Linux x86_64 CPU: `d4ea6a1a1e3d98ae55efb136ea62c1e86406547896766fc14dd75cc75e9393dd`.

## Instalación (explícita; no descarga nada al entrar a Firebase)

Linux x86_64 con glibc compatible con Ubuntu 24.04 y Python 3.11+:

```sh
# Solo si has leído y aceptado la licencia del modelo:
python local-models/install-image.py --accept-model-license
```

En otras plataformas, compila/instala el motor CPU siguiendo la [guía oficial](https://github.com/leejet/stable-diffusion.cpp/tree/400a53052b71177602590abfb33f8a39829d7d0a). Puedes descargar solo los pesos con `--weights-only` y configurar ambas rutas:

```sh
export NEXUS_SD_BINARY="/ruta/local/sd-cli"
export NEXUS_SD_MODEL="/ruta/local/stable-diffusion-v1-5-pruned-emaonly-Q4_0.gguf"
export NEXUS_SD_THREADS=2
```

Se recomienda un equipo con varios GB de RAM libre (8 GB totales o más), bastante espacio y paciencia. El motor ejecuta todo en CPU. Los dispositivos Android necesitarían un entorno nativo compatible (p. ej. compilación oficial para Termux); el modelo no se ejecuta directamente dentro de una página estática de Firebase. No se promete compatibilidad en todos los móviles. No se necesita proveedor de inferencia en la nube ni API de pago. No se deben subir pesos ni binarios al repositorio. El adaptador verifica entradas, usa rutas controladas por configuración local y `spawn` sin shell, archivos temporales para el prompt (eliminados al terminar), tiempo máximo de 15 min configurable y admite cancelación. El modelo local produce PNG reales de 256–768 px.

## Prueba

```sh
node --input-type=module - <<'JS'
import {writeFile} from 'node:fs/promises';
import {imageStatus, runImage} from './local-models/image.mjs';
console.log(imageStatus());
const image = await runImage({prompt:'an orange cat sleeping next to a blue teacup, detailed painting',width:512,height:512,steps:20,seed:42});
await writeFile('nexus-sd-output.png', image.data);
JS
```

La generación puede demorar mucho en CPU. Para comprobar el flujo con menos cómputo se puede ensayar 256×256 y 1–2 pasos, lo que NO representa la calidad normal. La descripción del modelo y la licencia externa deben conservarse en las interfaces que lo usan.

### Verificación de inferencia

Se ejecutó el adaptador con el paquete CPU y peso fijados, ambos con SHA-256 comprobado. Prueba del 29/12/2026: 256×256, 2 pasos, semilla 42, 2 hilos, 33,504 segundos, PNG de 162.853 bytes; SHA-256 de la salida `c58774d4a964c2ba84d2d71d6d87641bfd53fb46f47d108e73e16eb4688c3636`. La imagen de prueba contiene ruido: este smoke test comprueba que los pesos generan píxeles reales y que el adaptador devuelve PNG válido, no la calidad visual a 20 pasos. Se conserva el valor normal de 20 pasos. También se probó validación de entrada, comprobación del motor/pesos, rechazo de salida no PNG, exclusión de trabajos simultáneos, plazo y cancelación mediante un ejecutable de prueba explícitamente simulado (`node --test local-models/image.test.mjs`).
