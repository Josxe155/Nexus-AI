# Nexus AI en Firebase
La interfaz y los pesos son estáticos; inferencia local, sin Cloud Functions ni GPU remota. Usar un proyecto independiente en Spark (sin activar facturación).
1. Crear el proyecto Nexus AI, registrar una aplicación web, habilitar Google en Authentication y crear Firestore y Realtime Database en modo de producción/bloqueado.
2. Antes del despliegue, comprobar el ID exacto y que /__/firebase/init.json incluya projectId, apiKey, appId y databaseURL; Firebase Hosting proporciona este JSON público. No guardar tokens, claves privadas ni credenciales de servicio.
3. Ejecutar `python scripts/build_firebase.py` y validar la carpeta dist-firebase.
4. Autorizar Firebase CLI, comprobar el proyecto y publicar únicamente sus reglas y Hosting: `firebase deploy --only firestore:rules,database,hosting --project ID_PROYECTO`. No usar ID de Nexus Chat o Cultura Viva.
5. Comprobar inicio de sesión con una cuenta real, orígenes autorizados y helper de autenticación; Usar el authDomain registrado por Firebase (firebaseapp.com) para ventanas emergentes; redirección solo en el mismo origen. Si se desea redirección directa en web.app, primero registrar exactamente su URI /__/auth/handler en el cliente OAuth de Google.
6. Comprobar escritura, lectura y borrado privado de Firestore, presencia privada por conexión en RTDB, y denegación de acceso con una segunda cuenta. No activar producción sin las reglas.
La aplicación no transmite conversaciones por iniciar sesión; cada usuario decide si guarda o restaura una copia privada. Firebase no es cifrado de extremo a extremo. La copia local puede permanecer en el navegador hasta que el usuario la borre; no usar un dispositivo compartido para guardar conversaciones privadas. El inicio de sesión no concede acceso a Gmail/Drive/Calendar. Cualquier futura integración debe solicitar permisos específicos y mínimos.
Fuentes: https://firebase.google.com/docs/auth/web/google-signin ; https://firebase.google.com/docs/auth/web/redirect-best-practices ; https://firebase.google.com/docs/firestore/security/rules-conditions ; https://firebase.google.com/docs/database/web/offline-capabilities

## Proveedores
Google, GitHub, Facebook y correo/contraseña están habilitados en el proyecto nexus-ia-web. La interfaz ofrece acceso, registro, verificación y recuperación por correo; las cuentas pueden vincular Google, GitHub o Facebook para conservar el mismo UID. No se solicitan permisos de repositorios.
Firebase Phone Authentication está habilitado como proveedor, pero el envío real de SMS requiere Blaze: la interfaz lo mantiene indisponible mientras el proyecto continúe sin facturación. No usar números ficticios para cuentas de producción ni desactivar reCAPTCHA.
Otros proveedores requieren su propio OAuth registrado y secretos configurados en Firebase, nunca en el código. Documentación: https://firebase.google.com/docs/auth/web/github-auth ; https://firebase.google.com/docs/auth/web/password-auth ; https://firebase.google.com/docs/auth/limits

El acceso Facebook utiliza el proveedor oficial de Firebase, sin permisos adicionales. En Meta debe autorizarse exactamente https://nexus-ia-web.firebaseapp.com/__/auth/handler y habilitarse el acceso público cuando corresponda. https://firebase.google.com/docs/auth/web/facebook-login

## Interfaz y datos locales
La nueva configuración agrupa cuenta, personalización, general, uso, notificaciones, voz, seguridad, herramientas, almacenamiento, privacidad e historial. El usuario puede entrar como invitado o usar OAuth oficial, sin enumerar cuentas del teléfono. Los historiales locales están separados por UID; los chats antiguos del invitado no se mezclan automáticamente. La foto editada y categoría de edad opcional se mantienen solo en el dispositivo, el nombre de una cuenta se actualiza en Firebase Auth al guardar. Las notificaciones locales solo pueden avisar de una respuesta mientras la app está abierta en segundo plano; no son tareas remotas ni push de servidor. No se incluye un plan de pago ni Codex simulado.
Pruebas de interfaz: instalar Playwright y Chromium o @sparticuz/chromium, compilar y ejecutar node tests/browser-settings.cjs. Usa proveedor simulado únicamente para comprobar flujos e aislamiento sin crear cuentas externas.

## Ajustes detallados
Archivado y desarchivado local y copia privada preservan el indicador archived; exportación JSON y borrado local por cuenta. El centro de privacidad informa sobre procesamiento local y copia opcional. La cuenta Nexus solo puede eliminarse tras autenticar de nuevo y escribir ELIMINAR; elimina su copia privada y presencia antes de eliminar la identidad, e intenta recuperar la copia si falla el borrado de identidad. No afecta la cuenta de Google, Facebook o GitHub. Utilizar pruebas de emulador para confirmar el flujo de eliminación antes de afirmar que se ha probado de extremo a extremo; no ejecutar la eliminación en cuentas reales durante pruebas.
La lista de sesiones muestra conexiones RTDB activas de la cuenta, no un inventario de sesiones remotas ni una herramienta de revocación. El filtro local de contenido sensible es básico y opcional, no es una garantía. Contacto de confianza, edad, fotos, diccionario y transcripciones optativas permanecen locales; no se envían avisos a ese contacto, no hay controles parentales remotos. Las voces usan únicamente voces locales, sin grabar audio. El almacenamiento usa navigator.storage.estimate cuando está disponible y separa los datos locales de cuota del navegador. El tema claro/oscuro/sistema, vibración y contexto son preferencias reales. Integraciones externas, PIN cifrado, MFA, ejecución remota, modelos superiores y notificaciones remotas se muestran no disponibles sin activar permisos o servicios de pago.

### Interfaz Nexus AI v13

- Tema oscuro neutro (#000, gris #2f2f2f), tema claro neutro opcional y adaptación a pantallas móviles, tablet y escritorio. El logo sigue siendo una N propia.
- Vista de Configuración con navegación lateral en escritorio, tarjetas en móviles, menú de información y acceso rápido por búsqueda.
- Menú Más: Espacio (notas locales), Proyectos (colecciones de conversaciones locales de la cuenta), Imágenes (galería local), recordatorios locales mientras la página está abierta, Nexus Code (editor y formateador JSON), Complementos, Personalizar y Sites (preview HTML aislado sin scripts ni red y descarga).
- Next: conversación de voz de un turno mediante reconocimiento local compatible y síntesis de voz del dispositivo. No hay escucha permanente, modo de fondo ni voz garantizada en todos los navegadores.
- Integraciones externas de datos (Gmail, Calendar, Drive, Canva, GitHub, etc.) continúan sin conectar; iniciar sesión en Firebase no autoriza acceso a sus datos. Nexus Code no ejecuta shell ni opera repositorios y Sites no publica páginas. No se modifican el modelo neuronal ni las reglas de Firebase.

### Sesión persistente (interfaz v14)

Firebase Auth se inicializa con persistencia local del navegador y alternativa IndexedDB local. La aplicación restaura el estado confirmado por el SDK en cada inicio, sin depender de una marca propia ni guardar contraseñas. Cerrar/reabrir el navegador no cierra la sesión; el cierre explícito se sincroniza entre pestañas. Al borrar datos del sitio o revocarse el acceso por seguridad, se requiere iniciar sesión nuevamente. Las sesiones son por origen y dispositivo.

Se verificó con Firebase Auth Emulator (proyecto demo, usuarios efímeros): inicio, recarga sin marca propia, cierre/reapertura de Chromium, cierre de sesión sincronizado, borrado de datos del sitio y migración de una sesión anterior con la persistencia predeterminada. La prueba `tests/browser-session.cjs` usa el SDK web 13.5.0 desde un directorio npm local indicado en `FIREBASE_SDK_DIR`, Chromium indicado en `CHROMIUM_PATH` y emulador Auth en 127.0.0.1:9199. No crea ni elimina usuarios en producción.

## Web v19 · Sincronización privada

Después de iniciar sesión, pulsa **Sincronizar chats** debajo del cuadro de mensaje o entra en **Configuración → Historial y datos → Activar sincronización**. Cada navegador debe autorizar el envío. Los invitados y las cuentas que no lo activan siguen en local. Desactivar conserva ambas copias. Para eliminar la copia privada, desactiva la sincronización y usa la opción manual. El historial sincronizado incluye los chats archivados. Los borrados del historial se propagan mientras la sincronización está activa.

Firestore guarda un documento por cuenta en `users/{uid}/private/history` con historial validado (hasta 650 000 bytes de JSON, 35 chats y 80 turnos por chat) y fecha del servidor. La sesión escucha cambios y escribe con transacciones comprobando la versión anterior. Si cambian ambas copias por separado, se detiene y el usuario puede exportar antes de guardar o restaurar. No hay fusión automática. Espera a que aparezca **Sincronizado** antes de cerrar. Si queda un borrador abierto, termina de editarlo para aplicar cambios remotos.

RTDB guarda únicamente la presencia por conexión en `presence/{uid}/connections/{connection}`. La inferencia, las preferencias y los archivos de los editores permanecen en el dispositivo. La protección es por UID, sin cifrado de extremo a extremo.

Pruebas con emuladores de demo-nexus-ai y Java 25, sin datos de producción. Usa Authentication en 9199, Firestore en 8081 y RTDB en 9000. Con firebase, @firebase/rules-unit-testing y Playwright disponibles, ejecuta desde la raíz:

```sh
python scripts/build_firebase.py
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8081
export FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9000
node tests/firebase-rules.mjs
node tests/history-sync.mjs
FIREBASE_SDK_DIR=node_modules/firebase CHROMIUM_PATH=/usr/bin/chromium node tests/browser-sync.cjs
```

Para la última prueba usa la versión web 13.5.0 del SDK oficial con los módulos firebase-app.js, firebase-auth.js, firebase-firestore.js y firebase-database.js.
