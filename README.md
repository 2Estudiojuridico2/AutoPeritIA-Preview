# AutoPeritIA

Aplicación web para el relevamiento, elaboración, documentación y resguardo de pericias viales.

## Estructura activa

La aplicación utiliza una arquitectura estática modular. Los archivos cargados por `index.html` son:

- `index.html`: estructura de la interfaz, formularios, pestañas, vista previa y carga de módulos.
- `css/styles.css`: presentación general, diseño adaptable y estilos de la documentación.
- `js/core.js`: navegación, datos del relevamiento, plantillas y generación del informe con Gemini.
- `js/croquis.js`: mapa, lienzo y herramientas de representación pericial.
- `js/export.js`: fotografías, anexos, nota de elevación, impresión y exportaciones.
- `js/db.js`: IndexedDB, base local, importación/exportación, respaldo y preferencias por pericia.
- `js/dispositivos.js`: vinculación directa entre dispositivos mediante WebRTC.
- `js/nube-drive.js`: conexión OAuth y respaldo/restauración/sincronización con Google Drive.

Los archivos con nombres de la arquitectura anterior que no aparecen en las etiquetas `script` de `index.html` no forman parte del flujo de ejecución actual.

## Formato documental preservado

El informe técnico mantiene como formato de referencia:

- Hoja A4 vertical.
- Fuente Times New Roman, 12 puntos.
- Interlineado 1,5.
- Márgenes: superior 4 cm, derecho 1 cm, inferior 2 cm e izquierdo 3 cm.
- Epígrafe y estructura institucional vigentes.

Los anexos pueden disponer de sus propios parámetros de página según la función documental correspondiente.

## Almacenamiento y conectividad

- La base principal se conserva localmente en IndexedDB del navegador.
- La exportación e importación de respaldos permite conservar y trasladar registros.
- La vinculación WebRTC requiere que ambos dispositivos intercambien manualmente los códigos de señalización y mantengan abierta la sesión.
- Google Drive utiliza OAuth y la API oficial de Drive. La autorización se solicita al usuario.
- La disponibilidad de cámara, GPS, brújula y acceso al sistema de archivos depende del navegador, del dispositivo y de los permisos concedidos.

## Publicación y pruebas

La aplicación se publica mediante GitHub Pages. Los cambios confirmados en el repositorio deben llegar a la versión publicada antes de realizar la prueba funcional en navegador.

La validación estática del código no sustituye las pruebas reales de cámara, impresión, persistencia local, transferencia entre dispositivos ni sincronización en Google Drive.

## Acceso multiusuario — etapa Spark

El portal `clientes.html` incorpora registro por correo, verificación de correo, perfil individual, aprobación administrativa, suspensión/rechazo y bitácora de decisiones. En esta etapa:

- El inicio de sesión y la recuperación de contraseña se realizan **solo por correo electrónico**.
- El nombre de usuario único se conserva y reserva en el perfil para habilitar el acceso alternativo en una etapa posterior.
- La autenticación utiliza Firebase Authentication (correo/contraseña).
- Los perfiles, roles, reservas de nombre y decisiones administrativas utilizan Cloud Firestore.
- Las reglas de seguridad se encuentran en `firebase/firestore.rules`.
- No se necesita Cloud Functions ni plan Blaze para este flujo de acceso por correo.
- La función `loginWithUsername` queda conservada en `functions/` como trabajo futuro; el portal Spark no la invoca ni importa el SDK de Functions.

### Limitación importante antes de producción multiusuario

La aplicación pericial principal sigue utilizando una única base IndexedDB local llamada `PericiasVialesCABA_DB`. El portal de cuentas todavía no autentica ni separa esa base por UID, y el módulo pericial no utiliza aún las rutas `tenants/{uid}/records` de Firestore. Por lo tanto, **la publicación del portal no equivale todavía a una separación segura de pericias entre distintos usuarios que compartan un mismo navegador o dispositivo**.

Hasta completar el control de sesión en `index.html` y el aislamiento/migración del almacenamiento local por UID, el despliegue debe considerarse una etapa de prueba del portal de identidad y administración, no el lanzamiento productivo de expedientes multiusuario. No migrar, borrar ni sobrescribir la base local existente como parte de esta etapa.

Ver [DEPLOY-SPARK.md](./DEPLOY-SPARK.md) para la secuencia de configuración y validación.

El módulo preparatorio `js/multiusuario-storage.js` y el documento [MULTIUSER-ISOLATION.md](./MULTIUSER-ISOLATION.md) describen la futura separación local por UID. El módulo aún no se carga desde `index.html` y no modifica la base histórica.
