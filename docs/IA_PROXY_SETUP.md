# Configuración del proxy seguro de IA — AutoPeritIA Preview

## Alcance

El navegador ya no debe enviar claves de Gemini u OpenAI directamente a los proveedores. Las solicitudes pasan por la función callable `generatePeritIA` en Firebase Functions, región `us-central1`.

La función:
- exige sesión Firebase autenticada y correo verificado;
- comprueba que el perfil exista, esté aprobado y haya aceptado las condiciones vigentes;
- limita el consumo por cuenta a 12 solicitudes por minuto y 150 por día;
- limita los textos de entrada y los modelos permitidos;
- reintenta respuestas transitorias 429/502/503/504 hasta tres intentos;
- no escribe los prompts ni el contenido pericial en logs propios;
- devuelve solo el texto generado y los identificadores de proveedor/modelo.

No se envían fotografías, croquis, coordenadas GPS ni metadatos de anexos.

## Proyecto Firebase

La configuración WEB versionada en `js/firebase-config.js` identifica actualmente el proyecto `autoperitia-clientes`. Antes de desplegar, verificar en Firebase Console que ese sea el proyecto que aloja Authentication, Firestore y la aplicación Preview. No asumir que otro proyecto de Google Cloud con nombre parecido es el destino correcto.

Se requiere Firebase CLI actualizado, permisos de despliegue y plan de facturación compatible con Cloud Functions de segunda generación y Secret Manager. **Importante:** Cloud Functions for Firebase requiere el plan Blaze con una cuenta de facturación vinculada. Hay cuotas mensuales sin cargo, pero el plan es de pago por uso y los despliegues pueden generar costos de infraestructura/almacenamiento; configurar alertas de presupuesto antes de habilitarlo. Gemini puede conservar su nivel gratuito de API si el proyecto cumple sus condiciones, pero eso no convierte en gratuito todo el backend.

## Secretos requeridos

Desde una terminal autenticada con Firebase CLI:

```bash
firebase use autoperitia-clientes
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set OPENAI_API_KEY
```

Ingresar cada clave en el prompt interactivo de la terminal. Nunca pegar claves en archivos del repositorio, issues, commits, navegador o conversaciones.

Los dos secretos están vinculados a la función porque el selector conserva ambos proveedores. Si no se dispone de una clave OpenAI, no habilitar ese proveedor para operadores hasta provisionar su secreto y validar su funcionamiento.

## Despliegue

Una vez verificados proyecto y secretos:

```bash
firebase deploy --only functions
```

El despliegue debe conservar la función existente `loginWithUsername` y publicar además `generatePeritIA`. No reemplazar ni borrar funciones existentes.

## Validaciones posteriores al despliegue

1. Confirmar en Firebase Functions que existan `loginWithUsername` y `generatePeritIA`.
2. Ingresar a Preview con una cuenta aprobada, correo verificado y condiciones aceptadas.
3. Verificar que el campo de credencial aparezca deshabilitado y que no sea necesario ingresar claves en el navegador.
4. Probar conexión con Gemini 3.5 Flash-Lite.
5. Ejecutar una corrección inteligente sobre texto ficticio y comprobar que el campo original no se modifique hasta aceptar la propuesta.
6. Generar un informe ficticio y comprobar que el informe previo y los datos locales se conserven ante errores.
7. Probar cuenta no autenticada/no aprobada, límite de solicitudes y respuestas transitorias 429/503.
8. Verificar en Network que el navegador llama a Firebase Functions y no a `generativelanguage.googleapis.com` ni a `api.openai.com` directamente.

## Consideraciones y pendientes de seguridad

- La función exige autenticación, aprobación de cuenta y límites por UID. App Check no se fuerza todavía en esta función porque la configuración WEB actual no tiene una Site Key reCAPTCHA activa. Una vez configurada y validada App Check en el dominio Preview, agregar `enforceAppCheck: true` a `generatePeritIA`.
- La cancelación desde el navegador impide aplicar una respuesta tardía, pero una solicitud ya recibida por el servidor puede continuar hasta que el proveedor termine o venza el timeout.
- El proxy protege las credenciales del proveedor; no cambia las políticas de retención o tratamiento del proveedor externo. No transmitir datos reservados o sensibles sin autorización institucional.
- Los límites son por cuenta, no constituyen un presupuesto global. Para una implementación institucional amplia se recomienda añadir presupuesto/alertas del proyecto y límites globales.
- No desplegar en producción desde esta rama. Este documento y los cambios de código corresponden exclusivamente a Preview.
