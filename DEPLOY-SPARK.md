# Despliegue del portal multiusuario — Firebase Spark

Esta guía habilita el portal de identidad y administración usando Firebase Authentication con correo/contraseña y Cloud Firestore. No requiere Cloud Functions ni plan Blaze para el flujo actual.

## 1. Configuración de Firebase

Proyecto Firebase confirmado para esta aplicación: **AutoPeritIA Clientes** (`autoperitia-clientes`). No confundirlo con el proyecto histórico de Google Cloud utilizado para Drive.

La configuración web pública ya está incorporada en `clientes.html`. El portal utiliza Firebase JavaScript SDK **13.5.1** mediante módulos ES cargados desde `gstatic`; no requiere npm ni Firebase Hosting.

1. En Firebase Console, verificar que la aplicación web registrada sea la correspondiente a `autoperitia-clientes`.
2. En Authentication → Sign-in method, habilitar **Email/Password**.
3. En Authentication → Settings → Authorized domains, agregar el dominio desde el que se publicará el portal: `2estudiojuridico2.github.io` (y cualquier dominio propio que se utilice).
4. Crear la base de datos de Cloud Firestore en modo producción.
4. En Authentication → Sign-in method, habilitar **Email/Password**.
5. En Authentication → Settings → Authorized domains, agregar los dominios desde los que se publicará el portal (por ejemplo, el dominio `github.io` correspondiente y cualquier dominio propio).
6. Crear la base de datos de Cloud Firestore en modo producción.

La configuración web de Firebase identifica el proyecto y puede estar en el código cliente. No incorporar claves privadas, credenciales de cuentas de servicio ni secretos administrativos al repositorio.

## 2. Publicación de reglas de seguridad

Desde una terminal con Firebase CLI autenticado y situado en la raíz del repositorio:

```bash
firebase login
firebase projects:list
firebase deploy --only firestore:rules --project ID_REAL_DEL_PROYECTO
```

El archivo `firebase.json` ya apunta a `firebase/firestore.rules`. El comando se limita deliberadamente a las reglas de Firestore: **no desplegar Functions** en Spark.

Las reglas aplican denegación por defecto, protegen roles y reservas de nombres, restringen perfiles y bitácoras, y reservan las rutas `tenants/{uid}/...` para la cuenta propietaria o un administrador activo. La aplicación pericial todavía debe integrarse con esas rutas antes de almacenar allí pericias.

## 3. App Check

El portal puede inicializar App Check si se configura la clave pública de reCAPTCHA v3. Para esta etapa, el acceso por correo no depende de Cloud Functions ni de App Check.

- Registrar la aplicación web en App Check y configurar reCAPTCHA v3.
- Reemplazar `COMPLETAR_RECAPTCHA_SITE_KEY` en `clientes.html` si se decide habilitarlo.
- Verificar primero las métricas en modo de observación.
- No activar enforcement para Authentication/Firestore hasta comprobar que el portal obtiene tokens válidos y que los flujos de registro, aprobación y acceso siguen funcionando.

No confundir App Check con las reglas de Firestore: son capas complementarias.

## 4. Crear el administrador inicial

El modelo de seguridad impide que un usuario se otorgue privilegios desde el navegador. El primer rol administrativo debe provisionarse manualmente por una persona con acceso de propietario al proyecto Firebase:

1. Abrir el portal y registrar la cuenta administradora con un correo controlado por el responsable del sistema.
2. Verificar el correo desde el mensaje recibido.
3. Volver al portal, confirmar la verificación y completar el perfil.
4. En Firebase Console → Authentication, copiar el UID exacto de esa cuenta.
5. En Firestore, crear manualmente el documento `roles/UID_EXACTO` con estos campos:

```json
{
  "role": "admin",
  "active": true
}
```

6. Cerrar sesión y volver a ingresar con el correo administrador. El panel de administración debe quedar visible.
7. Desde el panel, aprobar la cuenta administradora y luego las demás cuentas autorizadas.

No crear una colección de roles pública ni habilitar escrituras de roles desde el cliente. Las reglas actuales deniegan expresamente crear, modificar o borrar documentos de `roles`.

## 5. Flujo que debe probarse

- Registro con correo y contraseña.
- Rechazo de contraseña débil y correo duplicado.
- Verificación de correo y reanudación del registro.
- Reserva única del nombre de usuario (todavía no sirve para iniciar sesión).
- Inicio de sesión con correo y contraseña.
- Recuperación de contraseña mediante correo.
- Cuenta pendiente: sin acceso a datos de trabajo.
- Cuenta aprobada: perfil y panel de cuenta accesibles.
- Suspensión/rechazo: acceso a datos de trabajo bloqueado por reglas.
- Administrador: puede aprobar, suspender y rechazar; cada cambio debe quedar en la bitácora.
- Dos cuentas distintas: comprobar que cada perfil y sus operaciones administrativas respetan las reglas.

## 6. Qué queda expresamente fuera de esta publicación

El portal `clientes.html` administra identidades y permisos, pero el entorno principal `index.html` continúa abriendo una IndexedDB compartida con el nombre `PericiasVialesCABA_DB`. El almacenamiento local no está particionado por UID y el editor aún no usa las rutas `tenants/{uid}/records`.

Por esa razón:

- Esta etapa sirve para validar el portal de registro, autenticación y administración.
- No anunciar todavía el sistema completo como multiusuario productivo.
- No permitir que varias cuentas utilicen el mismo perfil de navegador con datos periciales reales.
- No borrar ni migrar la base local histórica.
- Antes del lanzamiento completo, implementar un control de sesión en el entorno pericial y un almacenamiento local aislado por UID, con una migración explícita y reversible de los datos existentes.

## 7. Acceso por nombre de usuario — etapa posterior

El formulario conserva la reserva única del nombre de usuario. La implementación de `functions/loginWithUsername` se mantiene como referencia futura, pero el portal Spark ya no importa ni invoca Firebase Functions, ni requiere Blaze para el inicio de sesión actual.

Para activar el acceso por nombre de usuario en el futuro habrá que revisar y probar App Check, habilitar facturación según los requisitos vigentes de Cloud Functions, desplegar la función segura y volver a incorporar el flujo de custom token en el cliente. No hacerlo como parte de este despliegue Spark.
