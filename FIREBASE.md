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
