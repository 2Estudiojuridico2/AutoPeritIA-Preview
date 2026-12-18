# Aislamiento local por usuario — diseño y estado

## Estado

Se incorporó `js/multiusuario-storage.js` como módulo preparatorio. **No se importa desde `index.html` y no interviene en el funcionamiento actual.** No abre bases automáticamente, no copia expedientes y no modifica `js/db.js`.

La aplicación continúa usando `PericiasVialesCABA_DB` hasta que se integre el control de sesión. Esta limitación es deliberada: conectar una segunda base sin detener el arranque de todos los módulos podría provocar escrituras en la base equivocada.

## Esquema verificado en el código actual

La base histórica declara versión 3 y estos almacenes:

| Almacén | Clave | Índices |
|---|---|---|
| `informes` | `id` | — |
| `eliminaciones` | `identidadRegistro` | — |
| `adjuntos` | `clave` | `periciaId`, `rol` |

El almacén `adjuntos` contiene datos binarios. Una migración debe preservar Blob/File y metadatos, no convertirlos a Base64 ni reducir las fotografías originales.

## Contrato del módulo preparatorio

- Nombre de base por usuario: `AutoPeritIA_Usuario_{UID}`.
- UID validado antes de formar el nombre.
- Apertura e inspección de la base histórica en modo lectura.
- Creación/inspección de una base aislada con el esquema esperado.
- Conteos por almacén para comprobaciones posteriores.
- Sin operación de migración, borrado, limpieza ni reasignación de expedientes.

## Secuencia obligatoria antes de integrar

1. Inicializar Firebase Auth y resolver el estado de sesión.
2. Exigir correo verificado, perfil aprobado y cuenta no suspendida/rechazada.
3. Bloquear el editor y cualquier módulo que pueda leer/escribir IndexedDB hasta terminar la autorización.
4. Abrir exclusivamente la base correspondiente al UID autenticado.
5. Al cerrar sesión o cambiar de cuenta, detener guardados/sincronizaciones pendientes, cerrar la conexión IndexedDB y limpiar datos en memoria de la sesión anterior.
6. Mantener la base histórica intacta y ofrecer una exportación verificable antes de cualquier migración.
7. Migrar solo después de que el responsable identifique expresamente qué cuenta será titular de los datos históricos. Nunca copiar automáticamente la misma base a todas las cuentas.
8. Comparar cantidades por almacén, claves, registros, eliminaciones, adjuntos y huellas de los binarios; conservar la base fuente sin cambios.
9. Probar dos cuentas en el mismo navegador, cierre/cambio de sesión, offline, fotos, croquis, exportación, restauración y Drive.

## Integración pendiente

El orden actual de scripts clásicos en `index.html` ejecuta los módulos periciales y `js/db.js` antes de que exista una puerta de autenticación. Por eso no alcanza con cambiar el nombre de la base dentro de `js/db.js`: se necesita coordinar el arranque completo y garantizar que ningún módulo use el almacenamiento antes de la autorización.

Firebase aún no está configurado en el repositorio. Hasta que se incorporen los datos públicos de la app web y se pruebe el flujo de Auth, este módulo debe permanecer desconectado. No publicar el sistema como multiusuario productivo ni desplegar cambios a producción por este avance.

## Criterio de preservación

La base histórica `PericiasVialesCABA_DB` no se elimina, renombra ni sobrescribe. Cualquier migración futura será una copia controlada y reversible; las fotos originales y las marcas de eliminación deben conservarse.

## Arquitectura concreta de la puerta de autenticación

La revisión de index.html, js/core.js y js/db.js confirmó que js/core.js declara el estado global db, mientras que js/db.js ejecuta inmediatamente indexedDB.open("PericiasVialesCABA_DB", 3). Al abrirse, su callback actualiza la interfaz y llama a sincronizarAhora(true). Por lo tanto, la puerta debe estar antes de la carga de los scripts periciales, no dentro de una función tardía del editor.

La integración futura seguirá este orden:

1. El HTML inicial muestra únicamente una pantalla de acceso/bloqueo; no incluye todavía los scripts periciales clásicos ni los controles de trabajo habilitados.
2. Un módulo de arranque importa Firebase Auth y Firestore, inicializa la aplicación con la configuración web y escucha onAuthStateChanged.
3. Para cada evento se incrementa una versión de sesión. Toda lectura asíncrona posterior comprueba que esa versión y el UID continúan vigentes antes de habilitar el trabajo.
4. Se exige user.emailVerified === true; después se consulta users/{uid} y se exige status === "approved". Los estados pending, suspended, rejected, el perfil inexistente y los errores de consulta mantienen bloqueado el entorno pericial.
5. Solo tras autorizar la cuenta se abre AutoPerITIA_Usuario_{uid}, se verifica su esquema y se asigna la conexión a la variable global db que consumen los módulos actuales.
6. Recién entonces se insertan los scripts clásicos en orden secuencial: IA, núcleo, croquis, exportación, adjuntos, base de datos, dispositivos y Drive. No se deben usar cargas paralelas porque existen dependencias globales entre módulos.
7. El primer arranque de js/db.js debe recibir una conexión ya abierta y validada; se elimina su apertura fija de PericiasVialesCABA_DB. Su sincronización inicial queda condicionada a que la sesión siga autorizada.
8. El rol administrador se obtiene desde roles/{uid} y habilita funciones administrativas, pero no sustituye la validación de correo ni la autorización de la cuenta.

## Cierre de sesión y cambio de identidad

El cierre no puede limitarse a llamar a Firebase signOut. Antes de cerrar o cambiar de UID se debe:

- Marcar la sesión como no autorizada de inmediato y bloquear la interfaz.
- Cancelar temporizadores de autoguardado, colas de exportación y tareas programadas que puedan escribir.
- Impedir nuevas sincronizaciones Drive y esperar o abortar de forma segura las operaciones en curso; nunca permitir que una tarea de la cuenta anterior continúe usando la conexión nueva.
- Retirar listeners y callbacks de la sesión, limpiar el estado global del expediente, fotos, croquis, cachés binarios y datos de usuario en memoria.
- Cerrar la conexión IndexedDB anterior y anular db antes de aceptar otra identidad.
- Al recuperar sesión, volver a validar correo, perfil y estado desde Firebase; no reutilizar una autorización en memoria de una cuenta anterior.

La pérdida de conectividad no equivale a cierre de sesión: una sesión ya validada puede continuar en modo offline con su base local propia, pero no se deben conceder nuevas autorizaciones offline a una identidad no validada ni permitir que una cuenta suspendida siga usando una sesión cuya revocación ya fue detectada.

## Criterios de aceptación antes de habilitar el módulo

- Al abrir la URL sin sesión, no se solicita ni abre ninguna base de datos pericial.
- Una cuenta sin verificar, sin perfil, pendiente, suspendida o rechazada no descarga ni ejecuta los módulos de trabajo.
- Dos cuentas diferentes en el mismo navegador abren nombres de IndexedDB diferentes y no ven registros ni adjuntos de la otra.
- Cerrar sesión durante un autoguardado o una sincronización no permite que esa tarea escriba en la base de la siguiente cuenta.
- Un cambio de estado de approved a suspended bloquea el acceso al detectarse y en la siguiente validación; los permisos Firestore siguen siendo la autoridad para operaciones remotas.
- El modo offline conserva únicamente la base del UID previamente autorizado en ese dispositivo.
- La base histórica se mantiene intacta y no se atribuye a ninguna cuenta hasta que se confirme su titularidad y se ejecute una migración reversible.
