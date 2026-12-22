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

## Principios jurídicos, institucionales y de seguridad desde el diseño

Estos principios son requisitos transversales del proyecto y deben considerarse desde el análisis, diseño, desarrollo, prueba y despliegue de cada funcionalidad. No constituyen una etapa documental posterior ni una declaración automática de cumplimiento normativo.

- **Privacidad desde el diseño y por defecto:** limitar la recopilación, exposición, conservación y circulación de datos a lo necesario para la finalidad informada.
- **Seguridad desde el diseño:** aplicar controles de acceso, autenticación, autorización, cifrado cuando corresponda, separación de datos por usuario, gestión segura de secretos y protección de respaldos.
- **Transparencia:** informar de manera comprensible qué datos se tratan, con qué finalidad, dónde se conservan, durante cuánto tiempo, quién puede acceder y qué servicios externos intervienen.
- **Consentimiento y elección informada:** cuando el tratamiento dependa de una decisión del usuario, solicitar una autorización específica, libre, previa, informada y revocable, sin presentarla como obligatoria si no lo es.
- **Control del usuario:** ofrecer, según corresponda, mecanismos para consultar, modificar, reemplazar, revocar o solicitar la eliminación de datos y credenciales conservados.
- **Trazabilidad y responsabilidad:** registrar las operaciones relevantes sin incorporar contraseñas, API keys, tokens ni otros secretos en logs, diagnósticos o reportes.
- **Minimización y finalidad:** utilizar los datos únicamente para los propósitos comunicados y evitar su reutilización o transferencia incompatible.
- **Servicios externos e inteligencia artificial:** identificar los proveedores intervinientes, explicar qué información se transmite y considerar sus condiciones, políticas de tratamiento, ubicación del procesamiento y límites de confidencialidad antes de habilitar su uso.
- **Credenciales personales:** ninguna API key debe conservarse sin una opción expresa del titular. Si se ofrece almacenamiento persistente, deberá diseñarse con protección criptográfica y aislamiento efectivo por cuenta; la clave no debe quedar expuesta en el navegador, en texto plano ni en registros técnicos. La alternativa de no conservarla debe seguir disponible.
- **Adecuación institucional:** antes de habilitar tratamientos o integraciones que involucren información de actuaciones, documentación pericial o infraestructura institucional, deben verificarse las normas, autorizaciones y políticas aplicables. La aceptación individual del usuario no reemplaza una autorización institucional que pudiera ser necesaria.

Cada nueva funcionalidad deberá contar, antes de considerarse terminada, con una revisión de sus implicancias jurídicas, institucionales, de privacidad y seguridad, además de sus pruebas técnicas y funcionales. Los textos de consentimiento, términos y condiciones y políticas de privacidad deberán reflejar el funcionamiento real del sistema y ser revisados conforme al marco normativo aplicable.

## Publicación y pruebas

La aplicación se publica mediante GitHub Pages. Los cambios confirmados en el repositorio deben llegar a la versión publicada antes de realizar la prueba funcional en navegador.

La validación estática del código no sustituye las pruebas reales de cámara, impresión, persistencia local, transferencia entre dispositivos ni sincronización en Google Drive.
