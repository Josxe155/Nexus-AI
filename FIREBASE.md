# Migración de Nexus AI a Firebase
La aplicación es estática: sus pesos se descargan y la inferencia ocurre en el navegador, sin Cloud Functions ni GPU remota.
1. Crear o seleccionar un proyecto Firebase independiente para Nexus AI, en el plan Spark.
2. Ejecutar `python scripts/build_firebase.py`.
3. Probar la carpeta `dist-firebase` con un servidor HTTP local.
4. Autorizar Firebase CLI y desplegar **únicamente** Hosting con el ID confirmado: `firebase deploy --only hosting --project ID_PROYECTO`.
5. Para autenticación de Google, registrar una aplicación web y habilitar Google en Authentication; añadir posteriormente el SDK/flujo autorizado. El chat local no depende del inicio de sesión. No se publica autenticación simulada ni se guardan credenciales en Git.
Documentación: https://firebase.google.com/docs/auth/web/google-signin y https://firebase.google.com/docs/hosting
