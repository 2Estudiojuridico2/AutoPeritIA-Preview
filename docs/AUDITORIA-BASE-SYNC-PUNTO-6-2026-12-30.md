# Auditoría técnica — Base / Sync (Punto 6)

**Fecha:** 30 de diciembre de 2026  
**Rama auditada:** `preview-source`  
**Commit auditado:** `94e5055029c2972ec84a419fcae64fd296443ea7ed4c6f9acd5065be8bc6e4ce`  
**Alcance:** autenticación y carga de módulos, IndexedDB, adjuntos, transferencia WebRTC, respaldo/importación JSON, sincronización/restauración Google Drive, endpoint opcional y pruebas automatizadas.  
**Producción:** no inspeccionada ni modificada.

## Dictamen ejecutivo

El Punto 6 no puede considerarse confiable para conjuntos grandes ni para una recuperación robusta ante interrupciones. Hay varias rutas de sincronización superpuestas y, aunque el transporte WebRTC envía fragmentos, el procesamiento vuelve a materializar expedientes y respaldos completos en memoria. El problema no se resuelve reduciendo el tamaño del fragmento.

El antecedente de un respaldo móvil de aproximadamente 480 MB es coherente con las limitaciones encontradas en el código. La arquitectura actual puede funcionar con conjuntos pequeños, pero no garantiza ese volumen ni una restauración reanudable.

## Hallazgos

### P0 — Respaldo manual móvil crea un único JSON completo

**Archivo:** `js/db.js`, función `compartirBackupMovil`.

- Lee todas las pericias mediante `getAll()`.
- Hidrata todos los adjuntos originales de todas las pericias en una sola colección.
- Construye un único objeto de respaldo, ejecuta `JSON.stringify` sobre el conjunto y crea un único `File`.
- En un respaldo de cientos de MB se mantienen simultáneamente estructuras, Data URL/Base64, texto JSON y Blob/File. Esto multiplica el consumo de memoria y puede cerrar o reiniciar el navegador del teléfono.

**Impacto:** el archivo puede no llegar a generarse, aunque la base local permanezca intacta.

### P0 — Importador JSON de PC no es incremental

**Archivo:** `js/db.js`, función `importarBackupJSON`.

- Usa `FileReader.readAsText(file)` y `JSON.parse` para leer el archivo entero.
- Prepara una colección de todos los registros verificados y un `Map` con todos los paquetes de adjuntos.
- Abre una transacción de escritura que consulta todos los informes existentes y procesa el conjunto completo.
- No existe cursor de progreso durable por expediente ni reanudación desde el último expediente confirmado.

**Impacto:** un JSON de 480 MB puede exceder la memoria disponible antes de escribir o durante la preparación. Una interrupción obliga a comenzar de nuevo.

### P1 — WebRTC fragmenta el envío, pero no la recepción ni la persistencia

**Archivo:** `js/dispositivos.js`.

- El canal envía bloques de 12 KiB, pero el receptor reserva un `Uint8Array` del tamaño total del expediente, hasta 128 MiB.
- Al terminar, convierte el bloque completo a texto, hace `JSON.parse`, crea otro JSON/archivo y llama al importador que vuelve a leerlo completo.
- El límite de 128 MiB es por expediente, no por conjunto. No es una garantía de que un expediente de ese tamaño pueda procesarse con la memoria disponible.
- El ACK se emite después del callback de importación, lo cual es una protección útil, pero no existe un cursor persistente para retomar automáticamente una sesión interrumpida.
- En ciertos errores de protocolo o tamaños/secuencias rechazados, el receptor descarta el estado y no siempre devuelve un ACK negativo explícito; el emisor puede quedar esperando hasta el timeout de 120 segundos.

**Impacto:** el envío por fragmentos no equivale a streaming de extremo a extremo ni a reanudación exacta.

### P1 — WebRTC no garantiza conectividad entre todas las redes

**Archivo:** `js/dispositivos.js`.

- La configuración ICE contiene un servidor STUN público, pero no un servidor TURN de retransmisión.
- La señalización depende de copiar y pegar manualmente la oferta y la respuesta.
- STUN ayuda a descubrir rutas de conexión, pero no resuelve todos los escenarios de NAT simétrico, redes institucionales, firewalls o aislamiento de clientes Wi-Fi.

**Impacto:** dos dispositivos pueden no establecer el canal aunque ambos tengan Internet. La indicación de conexión no debe prometer conectividad universal.

### P1 — Google Drive también acumula adjuntos en memoria

**Archivo:** `js/nube-drive.js`.

- `obtenerInstantaneaLocalDrive` lee todos los informes y llama a `hidratarRegistrosDesdeAdjuntos` para el conjunto completo.
- `ejecutarRespaldoDrive` genera el JSON integral completo y un Blob único.
- `ejecutarSincronizacionDrive` obtiene y vuelve a hidratar todos los registros locales antes de fusionar.
- Aunque `crearRegistrosCompactosDrive` procesa cada pericia en un bucle, recibe previamente la colección ya hidratada; por eso el comentario de procesamiento individual no elimina la acumulación previa.
- La sincronización descarga estados completos de dispositivos y conserva colecciones de estados/remotos en memoria.

**Impacto:** Drive no es una alternativa segura para un conjunto grande mientras el camino de lectura y preparación siga siendo global.

### P1 — Restauración de Drive anuncia inicio, no confirmación

**Archivo:** `js/nube-drive.js`, función `restaurarRespaldo`.

- Descarga el JSON completo con `response.text()`, lo parsea y vuelve a serializar los informes para crear un `File`.
- Llama a `importarBackupJSON` sin esperar el resultado de su transacción ni recibir su callback `onComplete`.
- Inmediatamente informa que la importación se inició.

**Impacto:** la interfaz puede mostrar un estado aparentemente satisfactorio mientras la importación posterior todavía falla o se aborta. Debe distinguirse descarga, validación, escritura y confirmación final.

### P2 — Hay una implementación duplicada que no participa de la carga activa

**Archivos:** `js/basedatos-sync.js`, `js/auth-gate.js`, `js/db.js`.

- `auth-gate.js` carga `db.js`, `dispositivos.js` y `nube-drive.js`, pero no carga `basedatos-sync.js`.
- `db.js` conserva otra implementación de sincronización por endpoint y funciones con nombres coincidentes.
- El archivo no cargado puede inducir a corregir una ruta que el usuario no está ejecutando.

**Impacto:** aumenta el riesgo de aplicar arreglos en el módulo equivocado y mantener contratos divergentes.

### P2 — Las rutas de sincronización no ofrecen las mismas capacidades

En la pestaña Base / Sync conviven:
- WebRTC directo entre navegadores.
- Google Drive.
- Endpoint JSON externo opcional.
- Exportación/importación manual JSON.

El endpoint propio bloquea registros con adjuntos Blob y advierte que no transporta eliminaciones con garantías equivalentes. La ruta JSON manual no es incremental. WebRTC tiene límite por expediente y no dispone de reanudación durable. Drive usa otro modelo de estados, manifiestos y documentos.

**Impacto:** “Sincronizar” no representa una operación única y consistente; el resultado depende de qué botón y qué ruta se utilicen.

### P2 — Las pruebas actuales no prueban el escenario de 480 MB

**Archivo:** `tests/app-contract.test.js`.

- Hay pruebas de contratos estáticos y algunas pruebas unitarias del importador y del canal.
- La prueba del respaldo móvil exige expresamente `getAll()` e hidratación conjunta de todos los informes; por lo tanto, hoy protege el patrón que provoca el riesgo de memoria.
- Las pruebas no simulan un conjunto de 480 MB, adjuntos grandes, pérdida de conexión a mitad de expediente, recarga de página, recuperación del último ACK ni una sesión real de dos navegadores.
- El resultado de CI de 70/70 acredita que las pruebas existentes pasan; no acredita que el flujo masivo funcione en dispositivos reales.

## Componentes que sí están presentes y deben conservarse

- Aislamiento local por cuenta: el nombre de IndexedDB se determina con el UID autenticado.
- Almacenes separados para informes, eliminaciones y adjuntos.
- Registro de eliminaciones (tombstones) para evitar resucitar pericias borradas.
- Huellas SHA-256 y validaciones de identidad/COP/sumario/año.
- Protección de originales y almacenamiento local de adjuntos como Blob.
- ACK de la PC antes de que el emisor continúe con el siguiente expediente.
- Reglas Firestore con acceso condicionado a cuenta aprobada, correo verificado y aceptación de términos.

Estos mecanismos son una base útil; deben integrarse en un flujo de transferencia progresiva, no reemplazarse por una reescritura destructiva.

## Orden de corrección recomendado

1. **Definir un único protocolo de transferencia por expediente** para teléfono ⇄ PC, con manifiesto de sesión, versión de protocolo, identificador estable de expediente, identidad natural, tamaños y huellas de cada adjunto.
2. **Separar metadatos y binarios:** no convertir fotografías originales a Base64 para transportarlas. Transferir metadatos JSON y adjuntos binarios por separado; persistir cada adjunto como Blob en la PC.
3. **Persistencia por expediente confirmada:** escribir un expediente y sus adjuntos en una transacción; emitir ACK solo tras completar la transacción y verificar huellas.
4. **Reanudación durable:** guardar en el dispositivo receptor el identificador de sesión y los expedientes/adjuntos confirmados; al reconectar, continuar desde el último ACK durable sin duplicar ni sobrescribir cambios.
5. **Importador manual progresivo:** sustituir la lectura JSON completa por un formato de paquete incremental compatible y un lector por bloques. Mantener compatibilidad de importación con respaldos históricos pequeños.
6. **Alinear Drive:** procesar y publicar pericia por pericia, sin hidratar toda la base; restaurar con el mismo motor incremental y esperar confirmación final.
7. **Resolver conectividad:** incorporar una estrategia ICE completa con TURN configurable/gestionado y diagnóstico claro de conectividad, sin depender de que STUN alcance.
8. **Unificar estados de interfaz:** diferenciar conectado, transfiriendo, verificando, guardado, interrumpido, reanudable y completado.
9. **Rehacer pruebas:** añadir pruebas de memoria acotada, adjuntos binarios, interrupción/reanudación, duplicados, tombstones, colisiones COP y confirmación transaccional; después ejecutar pruebas reales en móvil y PC con datos sintéticos de gran volumen.

## Verificación disponible al momento de la auditoría

En el commit auditado `94e5055`:
- JavaScript y contratos existentes: CI aprobado.
- Reglas Firestore: CI aprobado.
- Build y despliegue de GitHub Pages Preview: aprobado.
- Los 70/70 tests existentes pasan, pero no cubren el escenario de transferencia masiva.

**Límite de esta auditoría:** es una revisión estática del código y de los workflows del repositorio. No se ejecutó una sesión autenticada en dos dispositivos reales ni se utilizaron datos periciales. Por eso no se afirma que la conexión esté funcionando; los hallazgos anteriores sí se desprenden directamente del código activo.

## Criterio de aceptación antes de considerar resuelto Sync Punto 6

- Un conjunto sintético de 480 MB se transfiere sin construir un JSON monolítico ni cargar el conjunto completo en memoria.
- Cada expediente y cada adjunto se verifican y confirman en el destino antes de avanzar.
- Una caída de red, cierre de pestaña o recarga permite reanudar desde el último bloque/expediente confirmado.
- Reintentar no duplica pericias, no altera identidades y no resucita eliminaciones.
- Los originales permanecen íntegros y disponibles en el destino.
- La interfaz solo declara “completado” después de la confirmación durable de todos los elementos.
- La misma batería pasa en Preview; Producción permanece intacta hasta la aprobación expresa.
