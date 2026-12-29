# API local de Nexus AI

API HTTP real, autenticada y sin dependencias adicionales. Usa el mismo modelo
experimental de 203.968 parámetros que el navegador, entrenado desde cero,
y su calculadora local. **No es una API pública de Firebase.** Firebase Hosting
solo sirve archivos estáticos en este proyecto; no ejecuta Node.js, no administra
claves de Nexus API y no consume estas consultas.

## Arranque

Instala Node.js 18 o superior. Desde el repositorio:

```sh
node api/server.mjs
```

El proceso muestra una clave aleatoria de 256 bits en la terminal. Cópiala en
un lugar privado mientras se ejecute. Desaparece al detener el proceso.
Para reutilizar una clave, puedes proporcionar la variable de entorno
`NEXUS_API_KEY`, con un secreto aleatorio de 32 caracteres o más. No pongas claves
en código, URLs, historial de comandos, capturas ni repositorios. Para usar otro
puerto, proporciona `NEXUS_API_PORT` (predeterminado: 8765).

En otro terminal Bash lee la clave sin escribirla en el historial:

```sh
read -rsp "Clave Nexus API: " NEXUS_KEY; echo
curl -s http://127.0.0.1:8765/v1/models \
  -H "Authorization: Bearer ${NEXUS_KEY}"
curl -s http://127.0.0.1:8765/v1/chat \
  -H "Authorization: Bearer ${NEXUS_KEY}" \
  -H 'Content-Type: application/json' \
  --data '{"message":"¿Quién eres?"}'
unset NEXUS_KEY
```

No abras el puerto a internet ni compartas la clave. El servidor se enlaza
únicamente con la interfaz local 127.0.0.1. No admite CORS, solicitudes de sitios
web, ni credenciales de Firebase. Si terminas el proceso y lo vuelves a ejecutar
sin una clave preestablecida, la clave anterior deja de funcionar.

## Rutas

- `GET /v1/models`: versión, tamaño, contexto y características del modelo.
- `POST /v1/chat`: cuerpo JSON con `message` (máximo 1000 caracteres), `history`
  opcional (hasta cuatro pares alternados user/assistant de máximo 1000
  caracteres cada uno) y `sample` booleano opcional. La respuesta JSON incluye
  `answer`, `model`, `experimental`, `status` y `tool` si corresponde.

El cuerpo no puede superar los 16 KiB. Solo una petición de chat se procesa a
la vez, y se admiten hasta 20 solicitudes de chat por minuto. Las entradas que
no caben en el contexto de 96 tokens devuelven un error 422. Los errores son
JSON, y el cliente debe manejar HTTP 401, 403, 413, 415, 422, 429 (incluye
Retry-After) y otros códigos estándar.

No almacena historial, prompts ni claves en archivos; la aplicación cliente
debe gestionar su propio historial. El modelo es experimental, todavía
limitado, y **no genera imágenes ni proporciona una API multimodal**.

## Pruebas

```sh
node --test tests/api.test.mjs
```
