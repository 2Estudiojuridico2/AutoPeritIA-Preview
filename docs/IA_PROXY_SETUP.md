# IA individual (BYOK) — AutoPeritIA Preview

## Arquitectura vigente

Cada operador obtiene su propia API Key ante el proveedor que elija, administra sus límites y costos, y la ingresa en la configuración de IA de AutoPeritIA.

- La clave se conserva únicamente en memoria JavaScript durante la sesión.
- No se guarda en Firestore, localStorage, IndexedDB, archivos JSON de respaldo ni en el repositorio.
- El proveedor y el modelo seleccionados sí se guardan en preferencias locales aisladas por UID.
- Al cerrar sesión se limpian las claves de la memoria de la aplicación.
- Las solicitudes se envían directamente desde el navegador al proveedor. No existe un proxy de IA de AutoPeritIA ni una clave compartida.
- Firebase Authentication y Firestore siguen gestionando el acceso multiusuario y los perfiles; no reciben la API Key.

## Gemini: Interactions API

La integración de Google utiliza REST:

`POST https://generativelanguage.googleapis.com/v1beta/interactions`

Encabezados:
- `Content-Type: application/json`
- `x-goog-api-key: <clave individual>`
- `Api-Revision: 2026-05-20`

Cuerpo:
- `model`: modelo elegido por el operador.
- `input`: texto del relevamiento o del texto a corregir.
- `system_instruction`: prompt institucional o de corrección, sin modificaciones.
- `generation_config.max_output_tokens`: 16000.
- `store: false`: evita almacenar el objeto Interaction en el servicio de Gemini.

La respuesta se extrae de los bloques de texto de los pasos `model_output`. Se rechazan interacciones incompletas o sin texto utilizable. No se transmite historial de conversaciones ni se utiliza `previous_interaction_id`.

Modelos configurados:
- `gemini-3.5-flash-lite`: predeterminado.
- `gemini-3.8-flash`: alternativo.

Ambos aparecen en el catálogo de modelos de Gemini. La disponibilidad efectiva y los límites dependen del proyecto y la cuenta del operador.

En AI Studio, las claves nuevas pueden ser claves de autorización vinculadas a una cuenta de servicio. Google indica que las claves estándar sin restricciones son rechazadas; las claves estándar con restricciones explícitas pueden continuar funcionando. Una clave recién creada puede tardar hasta un minuto en activarse. Si aparece un HTTP 401 inmediato, esperar y reintentar antes de regenerarla.

## Riesgos y deberes de custodia

La conexión directa desde el navegador satisface el requisito de que cada operador use su propia clave, pero no ofrece el aislamiento de credenciales que proporciona un backend. La clave puede ser inspeccionada por alguien con acceso al dispositivo, al perfil del navegador, a las herramientas de desarrollo o a las comunicaciones del equipo. Por ello:

1. Usar un dispositivo y perfil de navegador confiables, protegidos por credenciales propias.
2. No compartir la sesión ni dejarla abierta en equipos compartidos.
3. No pegar claves en informes, notas, archivos, repositorios, capturas ni conversaciones.
4. Cerrar sesión al terminar y revocar la clave ante cualquier sospecha de exposición.
5. Revisar consumos, cuotas, permisos y cargos directamente en el panel del proveedor.
6. No transmitir datos reservados, sensibles o protegidos sin autorización institucional y habilitación normativa.

La autenticación de AutoPeritIA no autentica al operador ante el proveedor de IA: son cuentas independientes.

## Pruebas pendientes en Preview

1. Ingresar con una cuenta autorizada.
2. Comprobar que el campo de API Key esté habilitado y que cada operador pueda aplicar su propia clave.
3. Confirmar que la clave no aparezca en localStorage, IndexedDB, Firestore ni en respaldos.
4. Probar la conexión con Gemini 3.5 Flash-Lite y luego Gemini 3.8 Flash.
5. Ejecutar corrección inteligente sobre texto ficticio y verificar que el original solo cambie si el operador acepta la propuesta.
6. Generar un informe ficticio y verificar que se conserve el anterior ante errores.
7. Revisar Network: la llamada Gemini debe dirigirse a /v1beta/interactions y no a Firebase Functions.
8. Cerrar sesión y confirmar que la memoria de claves se limpie.

No desplegar en producción desde esta rama.