# AutoPeritIA Android Camera — integración nativa

Esta carpeta contiene la capa Android aislada para la captura fotográfica continua. No reemplaza el frontend ni la base local web.

## Alcance

- Una sola apertura de la cámara integrada de AutoPeritIA.
- Capturas sucesivas dentro de la misma sesión.
- Finalizar devuelve todas las fotografías tomadas.
- Los originales se escriben como JPEG en el almacenamiento privado de la aplicación.
- La web los incorpora de a uno mediante el pipeline existente de `cargarFotos`.
- Los archivos temporales no se eliminan desde la cámara: la confirmación y limpieza deben ocurrir después de verificar que IndexedDB persistió los originales.

## Preparación y compilación

El repositorio publicado actualmente es una web estática y no contiene un proyecto Android generado. En una copia de trabajo de esta rama:

1. Instalar Node.js 20+, JDK 17 y Android Studio con Android SDK.
2. Ejecutar `npm install`.
3. Ejecutar una sola vez `npm run android:add` para generar el wrapper Capacitor.
4. Ejecutar `npm run android:sync` para copiar el frontend y aplicar la capa CameraX.
5. Abrir con `npm run android:open` y compilar/instalar en un dispositivo Android físico.

El script prepara una copia `www/` excluyendo Git, dependencias y fuentes Android. No modifica los archivos web originales. No ejecutar la generación Android sobre Producción ni sobre la rama de publicación web.

La rama incorpora un workflow de compilación Android para detectar errores de integración y publicar el APK de depuración como artefacto cuando la compilación automática resulte exitosa.

Paquetes requeridos en Android:
- Capacitor Android (misma versión mayor que el runtime JS).
- CameraX: `camera-camera2`, `camera-lifecycle`, `camera-view`.
- AndroidX Activity y AppCompat.

Fuentes:
- `app/src/main/java/com/autoperitia/app/MainActivity.kt`
- `app/src/main/java/com/autoperitia/app/CameraSessionPlugin.kt`
- `app/src/main/java/com/autoperitia/app/CameraCaptureActivity.kt`
- `app/src/main/AndroidManifest-camera-snippet.xml` (integrar permisos y Activity en el manifiesto generado).

## Condición de cierre

La integración no se considera terminada hasta compilar el APK e instalarlo en un Android físico. Deben verificarse: permiso denegado/concedido, varias tomas, cancelación, interrupción de Activity, recuperación de temporales, persistencia de originales en IndexedDB, Anexo I, reinicio de la app y ausencia de duplicados. Firebase y Google Drive requieren además configurar y probar los orígenes/paquetes Android correspondientes.

No se declara funcionalidad Android probada por el solo hecho de que los fuentes estén presentes.
