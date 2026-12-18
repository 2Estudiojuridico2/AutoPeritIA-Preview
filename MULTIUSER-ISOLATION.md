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
