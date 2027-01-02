import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const html = fs.readFileSync('index.html', 'utf8');
const gateSource = fs.readFileSync('js/auth-gate.js', 'utf8');
const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const inlineScripts = scriptTags
  .filter(match => !/\bsrc\s*=/.test(match[1]))
  .map(match => match[2])
  .filter(source => source.trim());
const referenciasHTML = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
  .map(match => match[1].split('?')[0]);
const referenciasGate = [...gateSource.matchAll(/\bsrc:\s*["']([^"']+)["']/g)]
  .map(match => match[1].split('?')[0]);
const localModules = [...new Set([...referenciasHTML, ...referenciasGate])]
  .filter(src => src.startsWith('./js/'))
  .map(src => src.slice(2));
const activeSources = [
  ...inlineScripts,
  gateSource,
  ...localModules.map(file => fs.readFileSync(file, 'utf8'))
];
const activeCode = activeSources.join('\n');
const declaredFunctions = new Set([
  ...[...activeCode.matchAll(/(?:async\s+)?function\s+([\w$]+)\s*\(/g)].map(match => match[1]),
  ...[...activeCode.matchAll(/\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/g)].map(match => match[1])
]);

test('el dominio se normaliza visualmente y en el modelo al ingresar', () => {
  const core = fs.readFileSync('js/core.js', 'utf8');
  assert.match(core, /actualizarCampoVehiculo\(\$\{idx\}, 'dominio', this\.value, true, this\)/);
  assert.match(core, /function actualizarCampoVehiculo\(idx, campo, valor, actualizaResumen, campoElemento = null\)/);
  assert.match(core, /toLocaleUpperCase\('es-AR'\)/);
  assert.match(core, /campoElemento\.value = valor/);
});

test('todos los módulos locales cargados por index.html existen', () => {
  assert.ok(localModules.length > 0, 'No se encontraron módulos locales activos.');
  assert.match(gateSource, /\.\/js\/dispositivos\.js\?v=/);
  assert.match(gateSource, /\.\/js\/nube-drive\.js\?v=/);
  assert.match(gateSource, /\.\/js\/adjuntos-local\.js\?v=/);
  assert.match(gateSource, /\.\/js\/db\.js\?v=/);
  for (const file of localModules) {
    assert.ok(fs.existsSync(file), 'Falta el módulo activo: ' + file);
  }
});

test('el centro de trabajo presenta accesos funcionales y comunica el modo local primero', () => {
  const styles = fs.readFileSync('css/styles.css', 'utf8');
  assert.match(html, /class="workspace-dashboard"/);
  assert.match(html, /Centro de trabajo pericial/);
  assert.match(html, /onclick="cambiarTab\('editor', document\.querySelectorAll\('\.tab-btn'\)\[0\]\)"/);
  assert.match(html, /onclick="nuevoInforme\(\)"/);
  assert.match(html, /onclick="cambiarTab\('anexo', document\.querySelectorAll\('\.tab-btn'\)\[1\]\)"/);
  assert.match(html, /onclick="cambiarTab\('biblioteca', document\.getElementById\('navBibliotecaConocimiento'\)\)"/);
  assert.match(html, /cambiarTab\('mispericias', document\.getElementById\('navMisPericias'\)\)/);
  assert.match(html, /Modo local primero/);
  assert.match(html, /jerarquía, nombre, LP y dependencia del personal interviniente/);
  assert.match(styles, /\.workspace-dashboard/);
  assert.match(styles, /\.workspace-shortcuts/);
  assert.match(styles, /@media \(max-width: 900px\)/);
});

test('el Laboratorio de IA abre en una vista independiente fuera de la navegación', () => {
  assert.match(html, /class="tab-btn ai-lab-launcher"[^>]*aria-haspopup="dialog"/);
  assert.match(html, /<dialog class="ai-lab-dialog" id="aiLabDialog"/);
  assert.match(html, /id="aiSidebarPanel"/);
  assert.doesNotMatch(html, /Accesos rápidos de pestañas:|Ctrl \\+ Alt \\+ [IFCETB]/);
  assert.match(html, /Laboratorio de IA/);
  assert.match(html, /Multimodelo/);
  assert.match(html, /id="apiKeyInput"/);
  assert.match(html, /id="modeloSelect"/);
  assert.match(html, /onclick="guardarApiKey\(\)"/);
  assert.match(html, /onclick="probarConexionIA\(\)"/);
  const workspaceStyles = fs.readFileSync('css/workspace-redesign.css', 'utf8');
  assert.ok(workspaceStyles.includes('.ai-lab-dialog::backdrop'));
  assert.ok(workspaceStyles.includes('.ai-lab-dialog > .ai-lab-screen > .ai-settings-content'));
  assert.match(html, /class="api-bar ai-actions"/);
});
test('el organismo interviniente conserva las opciones UFLA y permite una denominación libre persistente', () => {
  assert.match(html, /<option value="OESTE">UFLA OESTE<\/option>/);
  assert.match(html, /<option value="NORTE">UFLA NORTE<\/option>/);
  assert.match(html, /<option value="SUR">UFLA SUR<\/option>/);
  assert.match(html, /<option value="ESTE">UFLA ESTE<\/option>/);
  assert.match(html, /<option value="LIBRE">Opción libre<\/option>/);
  assert.match(html, /id="fiscaliaLibreWrap" hidden/);
  assert.match(html, /id="fiscaliaLibre"/);
  const core = fs.readFileSync('js/core.js', 'utf8');
  assert.match(core, /function actualizarCampoFiscaliaLibre\(/);
  assert.match(core, /function obtenerOrganismoInterviniente\(/);
  assert.match(core, /const fiscaliaRaw = obtenerOrganismoInterviniente\(\)/);
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /fiscaliaLibre: leerValor\('fiscaliaLibre'\)/);
  assert.match(db, /establecerValor\('fiscaliaLibre', r\.fiscaliaLibre\)/);
  assert.match(db, /actualizarCampoFiscaliaLibre\(\)/);
  const exports = fs.readFileSync('js/export.js', 'utf8');
  assert.match(exports, /const fisc = obtenerOrganismoInterviniente\(\)/);
  assert.match(exports, /const destinatario = document\.getElementById\('fiscalia'\)\?\.value === 'LIBRE' \? fisc/);
});

test('el portal de usuarios está enlazado desde el centro de trabajo y permite volver', () => {
  const portal = fs.readFileSync('clientes.html', 'utf8');
  assert.match(html, /window\.location\.href='\.\/clientes\.html'/);
  assert.match(portal, /class="brand-home" href="\.\/inicio\.html"/);
  assert.match(portal, /Crear una cuenta/);
  assert.match(portal, /Correo electrónico o nombre de usuario/);
  assert.match(portal, /Administración de cuentas/);
  assert.match(portal, /firebase-config\.js/);
  assert.match(portal, /firebaseConfigEstaCompleta/);
  assert.match(portal, /\.brand-home/);
});

test('los identificadores HTML no están duplicados', () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  const seen = new Set();
  const duplicates = new Set();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  assert.deepEqual([...duplicates], [], 'Hay identificadores HTML duplicados.');
});

test('los manejadores inline apuntan a funciones disponibles', () => {
  const handlers = [...html.matchAll(/\bon(?:click|change|input|submit|load|error)\s*=\s*["']([^"']+)["']/gi)]
    .map(match => match[1]);
  const called = new Set();
  for (const handler of handlers) {
    for (const match of handler.matchAll(/(?:^|[;{}\s])([A-Za-z_$][\w$]*)\s*\(/g)) {
      called.add(match[1]);
    }
  }
  const builtins = new Set([
    'if', 'for', 'while', 'switch', 'alert', 'confirm', 'console', 'Math',
    'String', 'Number', 'Date', 'Array', 'setTimeout', 'clearTimeout',
    'parseInt', 'parseFloat', 'URL', 'JSON'
  ]);
  const missing = [...called].filter(name => !declaredFunctions.has(name) && !builtins.has(name));
  assert.deepEqual(missing, [], 'Hay funciones de interfaz sin implementación activa.');
});

test('el guardado protege la identidad y evita expedientes vacíos o duplicados', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /if \(!tieneContenidoReal\)/);
  assert.match(db, /guardarRegistroAtomico\(/);
  assert.match(db, /buscarDuplicadoCOP\(registro, existentes\)/);
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  assert.match(capa, /validarExistentes\(existentes\)/);
  assert.match(capa, /storeInformes\.put\(preparado\.registro\)/);
  assert.match(capa, /preparado\.adjuntos\.forEach\(adjunto => storeAdjuntos\.put\(adjunto\)\)/);
  assert.match(capa, /tx\.oncomplete = \(\) => resolve\(\{ guardado: true/);
  assert.match(db, /await guardarEnBD\(true\)/);
});

test('el procesamiento fotográfico conserva originales y bloquea acciones durante la cola', () => {
  const source = fs.readFileSync('js/export.js', 'utf8');
  assert.match(source, /blobOriginal:\s*file/);
  assert.match(source, /fotosPendientesProcesamiento\s*\+=\s*files\.length/);
  assert.match(source, /bloqueadoPorColaFotos/);
  assert.match(source, /reader\.onerror/);
  assert.match(source, /img\.onerror/);
});

test('la restauración desde Drive valida el respaldo y aplica sus eliminaciones', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.match(source, /Number\(datos\.versionRespaldo\) !== 1/);
  assert.match(source, /Number\(datos\.cantidad\) !== registros\.length/);
  assert.match(source, /incorporarEliminacionesRemotasParaRestauracion\(\)/);
  assert.match(source, /hasOwnProperty\.call\(datos, 'eliminadas'\)/);
  assert.match(source, /normalizarEliminaciones\(datos\.eliminadas\)/);
  assert.match(source, /autoperitiaIncorporarEliminacionesRemotas\(eliminadasRespaldo\)/);
  assert.match(source, /importarBackupJSON\(/);
  const inicioRestauracion = source.indexOf('async function restaurarRespaldo()');
  const finRestauracion = source.indexOf('async function ejecutarSincronizacionDrive(', inicioRestauracion);
  assert.ok(inicioRestauracion >= 0 && finRestauracion > inicioRestauracion,
    'No se pudo aislar la restauración desde Drive.');
  const restauracion = source.slice(inicioRestauracion, finRestauracion);
  assert.match(restauracion, /const datos = await respuesta\.json\(\)/,
    'La restauración debe parsear el JSON descargado una sola vez.');
  assert.match(restauracion, /preparsedData: datos/,
    'El importador debe reutilizar el objeto ya parseado y no repetir el parseo integral.');
  assert.match(restauracion, /await new Promise\(resolve =>[\s\S]*?onComplete: resolve/,
    'Drive debe esperar el resultado final del importador local.');
  assert.match(restauracion, /if \(!resultadoImportacion\?\.ok\)/,
    'Un fallo de escritura local no puede mostrarse como restauración exitosa.');
  assert.match(restauracion, /La base local confirmó la escritura/,
    'El estado final debe indicar confirmación y no solo inicio de importación.');

  const inicioRespaldo = source.indexOf('async function ejecutarRespaldoDrive(');
  const finRespaldo = source.indexOf('async function listarRespaldos(', inicioRespaldo);
  assert.ok(inicioRespaldo >= 0 && finRespaldo > inicioRespaldo,
    'No se pudo localizar la creación del respaldo integral.');
  const respaldo = source.slice(inicioRespaldo, finRespaldo);
  assert.match(respaldo, /obtenerInstantaneaLocalDrive/);
  assert.match(respaldo, /instantaneaLocal\.eliminadas/);
  assert.match(respaldo, /instantaneaLocal\.manifiesto/);
  assert.match(respaldo, /leerRegistroParaRespaldoDrive\(meta\.id\)/,
    'Drive debe leer y procesar una pericia por vez.');
  assert.match(respaldo, /new Blob\(\[JSON\.stringify\(registro\)\]/,
    'Cada informe debe incorporarse al archivo integral como Blob independiente.');
  assert.match(respaldo, /archivarPericiasEnDrive\(\[registro\]/,
    'Los anexos deben archivarse por pericia, sin acumular todos los registros.');
  assert.match(respaldo, /const contenidoBlob = new Blob\(partesJSON/);
  assert.match(respaldo, /'X-Upload-Content-Length': String\(contenidoBlob\.size\)/);
  assert.match(respaldo, /mismaInstantaneaDrive\(instantaneaLocal, instantaneaFinal\)/,
    'La copia se cancela si la base cambia durante la preparación.');
  assert.doesNotMatch(respaldo, /registrosSellados|const registros = instantaneaLocal\.registros/);
  const inicioSnapshot = source.indexOf('async function obtenerInstantaneaLocalDrive()');
  const finSnapshot = source.indexOf('async function leerRegistroParaRespaldoDrive(', inicioSnapshot);
  assert.ok(inicioSnapshot >= 0 && finSnapshot > inicioSnapshot);
  const snapshot = source.slice(inicioSnapshot, finSnapshot);
  assert.match(snapshot, /openCursor\(\)/);
  assert.doesNotMatch(snapshot, /objectStore\('informes'\)\.getAll\(\)/);
  assert.match(source, /db\.transaction\(\['informes', 'eliminaciones'\], 'readonly'\)/,
    'Las pericias y sus tombstones deben partir de una única instantánea transaccional.');
  assert.match(respaldo, /eliminadas/);
});


test('los estados Drive rechazan cantidades incompletas y preservan compatibilidad v1', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = source.indexOf('function validarCantidadEstadoDispositivo(');
  const fin = source.indexOf('async function descargarEstadoDispositivo(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el validador de cantidad.');
  const sandbox = { Number, String, Error };
  vm.runInNewContext(source.slice(inicio, fin) +
    '\nglobalThis.__validarCantidad = validarCantidadEstadoDispositivo;', sandbox);
  const validar = sandbox.__validarCantidad;
  assert.equal(validar({ version: 2, cantidad: 2, informes: [{}, {}] }, { name: 'estado-v2' }), undefined);
  assert.throws(() => validar({ version: 2, cantidad: 3, informes: [{}, {}] }, { name: 'estado-v2' }),
    /cantidad de pericias/);
  assert.throws(() => validar({ version: 2, informes: [] }, { name: 'estado-v2' }),
    /cantidad de pericias/);
  assert.equal(validar({ version: 1, informes: [{}] }, { name: 'estado-v1' }), undefined,
    'Los estados v1 históricos sin cantidad declarada deben seguir siendo compatibles.');
  assert.throws(() => validar({ version: 1, cantidad: 2, informes: [{}] }, { name: 'estado-v1' }),
    /cantidad de pericias/);
  assert.match(source, /validarCantidadEstadoDispositivo\(datos, archivo\);/,
    'La sincronización y la restauración de eliminaciones deben validar el mismo estado remoto.');
});

test('la sincronización prepara documentos una sola vez antes de publicar referencias compactas', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicioSync = source.indexOf('async function ejecutarSincronizacionDrive(');
  const finSync = source.indexOf('async function sincronizarConDrive(', inicioSync);
  assert.ok(inicioSync >= 0 && finSync > inicioSync, 'No se pudo localizar el flujo de sincronización.');
  const sincronizacion = source.slice(inicioSync, finSync);
  assert.match(sincronizacion, /const registrosLocales = await obtenerRegistrosLocales\(\);/);
  assert.doesNotMatch(sincronizacion, /hidratarRegistrosDesdeAdjuntos\s*\(/,
    'La fusión compara metadatos y no debe hidratar adjuntos históricos en bloque.');
  assert.match(sincronizacion, /db\.transaction\(\['informes', 'eliminaciones', 'adjuntos'\], 'readwrite'\)/,
    'La persistencia de informes, eliminaciones y adjuntos debe ser atómica.');
  assert.doesNotMatch(sincronizacion, /La fusión de sincronización todavía no admite registros con adjuntos Blob/);
  assert.equal(sincronizacion.includes('await archivarPericiasEnDrive('), false,
    'La sincronización no debe archivar por separado antes de publicar.');

  const inicioCompactos = source.indexOf('async function crearRegistrosCompactosDrive(');
  const finCompactos = source.indexOf('async function publicarEstadoDispositivo(', inicioCompactos);
  assert.ok(inicioCompactos >= 0 && finCompactos > inicioCompactos,
    'No se pudo localizar la preparación de estados compactos.');
  const compactos = source.slice(inicioCompactos, finCompactos);
  assert.ok(compactos.includes('await archivarPericiasEnDrive([registro], carpetaId,'),
    'Cada documento faltante debe archivarse y verificarse antes de publicar su referencia compacta.');

  const finPublicacion = source.indexOf('function programarSincronizacionAutomatica(', finCompactos);
  const publicacion = source.slice(finCompactos, finPublicacion);
  assert.ok(publicacion.includes('await crearRegistrosCompactosDrive(registros, carpetaId)'),
    'La publicación debe preparar y verificar los documentos antes de subir el estado.');
});


test('Drive solo declara confirmada la huella después de completar la carga del archivo', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicioHuella = source.indexOf('async function guardarHuellaArchivoDrive(');
  const finHuella = source.indexOf('async function guardarArchivoDrive(', inicioHuella);
  const huella = source.slice(inicioHuella, finHuella);
  const inicioArchivo = finHuella;
  const finArchivo = source.indexOf('async function ', inicioArchivo + 20);
  const archivo = source.slice(inicioArchivo, finArchivo);
  assert.ok(inicioHuella >= 0 && finHuella > inicioHuella && finArchivo > finHuella,
    'No se pudieron aislar las rutinas de carga y confirmación de huella.');

  assert.match(huella, /sha256Confirmada:\s*'true'/,
    'La huella debe distinguirse como confirmada después de la carga.');
  assert.match(archivo, /sha256Confirmada === 'true'/,
    'Un metadato heredado o incompleto no debe habilitar la omisión de carga.');
  assert.match(archivo, /Number\(archivoExistente\.size\) === Number\(blob\.size\)/,
    'La reutilización también debe comprobar el tamaño del contenido.');

  const inicioCargaNueva = archivo.indexOf('const propiedadesNuevas = { ...propiedades };');
  const envio = archivo.indexOf('const carga = await fetch(urlCarga', inicioCargaNueva);
  const confirmacion = archivo.indexOf('await guardarHuellaArchivoDrive(archivoSubido, huella)', envio);
  assert.ok(inicioCargaNueva >= 0 && envio > inicioCargaNueva && confirmacion > envio,
    'La huella se debe registrar después de completar el PUT resumable.');
  assert.equal(archivo.slice(inicioCargaNueva, envio).includes('sha256: huella'), false,
    'La metadata inicial nunca debe declarar como íntegra una carga todavía pendiente.');
  assert.match(archivo.slice(envio), /if \(!carga\.ok\)[\s\S]*?if \(huella\)[\s\S]*?carga\.clone\(\)\.json\(\)/,
    'La respuesta exitosa debe aportar el identificador del archivo antes de confirmar su huella.');
});

test('la caché de estados Drive se invalida cuando cambia la huella SHA-256', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.match(source, /const versionRemota = String\(archivoEstado\.modifiedTime \|\| ''\) \+ '\\|' \+ String\(archivoEstado\.size \|\| ''\) \+ '\\|' \+ String\(archivoEstado\.appProperties\?\.sha256 \|\| ''\);/);
});

test('la eliminación local y su marca de sincronización se confirman atómicamente', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('function eliminarDeBD(');
  const fin = source.indexOf('async function nuevoInforme(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la rutina de eliminación.');
  const eliminacion = source.slice(inicio, fin);
  assert.ok(eliminacion.includes("String(id) === String(informeActualId)"),
    'No debe eliminarse la pericia que permanece abierta en el editor.');
  assert.ok(eliminacion.includes('db.transaction(["informes", "eliminaciones", "adjuntos"], "readwrite")'),
    'El borrado y su marca deben compartir una transacción.');
  assert.ok(eliminacion.includes('storeEliminaciones.put(') && eliminacion.includes('eliminarAdjuntosEnTransaccion(tx, id)') && eliminacion.includes('store.delete(id)'),
    'La marca de eliminación y el borrado deben ejecutarse en la misma transacción.');
  assert.ok(eliminacion.includes("notificarCambioBaseLocal('eliminacion'"),
    'Los demás componentes deben recibir la notificación del borrado confirmado.');

  const inicioCarga = source.indexOf('async function cargarDesdeBD(');
  const finCarga = source.indexOf('function eliminarDeBD(', inicioCarga);
  const carga = source.slice(inicioCarga, finCarga);
  assert.ok(carga.indexOf('await guardarEnBD(true)') < carga.indexOf('db.transaction'),
    'Antes de cambiar de expediente debe confirmarse el guardado del editor actual.');
});


test('el respaldo móvil conserva una instantánea y empaqueta adjuntos binarios sin Base64', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function compartirBackupMovil() {');
  const fin = source.indexOf('async function importarBackupJSON(event)', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el generador del paquete móvil.');
  const respaldo = source.slice(inicio, fin);
  assert.match(respaldo, /db\.transaction\(\['informes','eliminaciones'\],'readonly'\)/);
  assert.match(respaldo, /objectStore\('informes'\)\.openCursor\(\)/);
  assert.match(respaldo, /objectStore\('eliminaciones'\)\.getAll\(\)/);
  assert.match(respaldo, /leerRegistroExportacion\(meta\.id\)/);
  assert.match(respaldo, /leerAdjuntosExportacion\(meta\.id\)/);
  assert.match(respaldo, /const estadoFinal=await new Promise/);
  assert.match(respaldo, /La base local cambió durante la exportación/);
  assert.match(respaldo, /formato:'APX-1'/);
  assert.match(respaldo, /entradas\.unshift\(\{nombre:APX_MANIFEST/);
  assert.match(respaldo, /crearArchivoAPX\(entradas\)/);
  assert.doesNotMatch(respaldo, /hidratarRegistroDesdeAdjuntos\(/);
  assert.doesNotMatch(respaldo, /JSON\.stringify\(informeCompleto\)/);
  assert.doesNotMatch(respaldo, /getAll\(\).*informes/);
  assert.doesNotMatch(respaldo, /datosLocales\.informes/);
  assert.match(source, /datos\.tipo === 'transferencia-dispositivos'[\s\S]*?Array\.isArray\(datos\.eliminadas\)/);
});
test('la transferencia directa procesa un expediente por vez y exige confirmación de la PC', () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  assert.ok(source.includes('const MAX_BYTES_POR_PERICIA = 128 * 1024 * 1024'));
  assert.ok(source.includes("tipo: 'transferencia-pericia'"));
  assert.ok(source.includes('const confirmacion = esperarConfirmacion(secuencia)'));
  assert.ok(source.includes('const resultado = await confirmacion'));
  assert.ok(source.includes("canal?.send('ACKREC"));
  assert.ok(source.includes('hidratarRegistroDesdeAdjuntos(db, local, { incluirOriginales: true })'));
  assert.ok(source.includes('transferencia-eliminaciones'));
  assert.ok(!source.includes('MAX_FRAGMENTOS_TRANSFERENCIA'));
  assert.ok(!source.includes('hidratarRegistrosDesdeAdjuntos(db, datosLocales.registros)'),
    'El emisor directo no debe hidratar y acumular todas las pericias.');
});


test('la transferencia WebRTC no queda bloqueada si el búfer se vacía antes del evento', async () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  const inicio = source.indexOf('  async function esperarBufferDisponible(conexion) {');
  const fin = source.indexOf('  async function enviarPericias()', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la espera del búfer WebRTC.');
  const sandbox = { Promise, queueMicrotask, setTimeout, clearTimeout };
  vm.runInNewContext(source.slice(inicio, fin) +
    '\nglobalThis.__esperarBuffer = esperarBufferDisponible;', sandbox);

  let buffer = 600 * 1024;
  const carrera = {
    onbufferedamountlow: null,
    get bufferedAmount() { return buffer; },
    set bufferedAmountLowThreshold(valor) {
      this.umbral = valor;
      // Simula que el transporte vacía el búfer justo al registrar el umbral,
      // antes de que pueda emitirse el evento esperado.
      buffer = 200 * 1024;
    }
  };
  await Promise.race([
    sandbox.__esperarBuffer(carrera),
    new Promise((_, reject) => setTimeout(() => reject(new Error('La espera quedó bloqueada.')), 100))
  ]);
  assert.equal(carrera.umbral, 256 * 1024);
  assert.equal(buffer, 200 * 1024);

  let bufferNormal = 600 * 1024;
  const normal = {
    onbufferedamountlow: null,
    get bufferedAmount() { return bufferNormal; },
    set bufferedAmountLowThreshold(valor) {
      this.umbral = valor;
      queueMicrotask(() => {
        bufferNormal = 100 * 1024;
        this.onbufferedamountlow?.();
      });
    }
  };
  await sandbox.__esperarBuffer(normal);
  assert.equal(bufferNormal, 100 * 1024);

  const listeners = new Map();
  const cerrando = {
    readyState: 'open',
    onbufferedamountlow: null,
    bufferedAmount: 600 * 1024,
    addEventListener(tipo, callback) { listeners.set(tipo, callback); },
    removeEventListener(tipo) { listeners.delete(tipo); },
    set bufferedAmountLowThreshold(valor) { this.umbral = valor; }
  };
  const esperaInterrumpida = sandbox.__esperarBuffer(cerrando);
  assert.ok(listeners.has('close'), 'Debe escuchar el cierre del canal mientras espera el drenaje.');
  cerrando.readyState = 'closed';
  listeners.get('close')();
  await assert.rejects(esperaInterrumpida, /interrumpió durante la transferencia/i);
  assert.equal(listeners.size, 0, 'Los listeners temporales deben retirarse al interrumpirse.');
});

test('la sincronización por endpoint falla de forma segura ante errores de lectura o escritura remota', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function sincronizarAhora(');
  const fin = source.indexOf('function notificarCambioBaseLocal(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la sincronización opcional por endpoint.');
  const sync = source.slice(inicio, fin);
  assert.ok(sync.includes('reqInformes.onerror = () => abortar(reqInformes.error)') && sync.includes('reqEliminaciones.onerror = () => abortar(reqEliminaciones.error)'),
    'Un error al leer IndexedDB no debe convertirse en una base vacía.');
  assert.ok(sync.includes('db.transaction(["informes", "eliminaciones"], "readonly")'),
    'La sincronización opcional debe consultar también las marcas de eliminación.');
  assert.ok(sync.includes('if (estadoLocal.eliminaciones.length)'),
    'El endpoint legado debe detenerse cuando no puede propagar eliminaciones.');
  assert.match(sync, /locales\.some\(registro => Number\(registro\?\.versionAlmacenamientoAdjuntos\) === 1\)/, 'El endpoint debe bloquearse mientras no soporte registros Blob.');
  assert.ok(sync.includes('if (!getResp.ok)'),
    'Un fallo HTTP de lectura remota debe detener la sincronización antes de fusionar.');
  assert.ok(sync.includes('else throw new Error(\'El servicio remoto devolvió un formato desconocido.'),
    'Una respuesta remota sin una lista de registros válida debe rechazarse.');
  assert.ok(sync.includes('if (!postResp.ok)'),
    'Un rechazo HTTP de escritura remota no debe anunciar sincronización exitosa.');
  assert.ok(sync.includes('const claveNatural = obtenerClaveIdentidadPericia(rem)') &&
    sync.includes('const mismaClaveNatural = claveNatural && Array.from(mapaFusion.values()).find'),
    'La sincronización heredada también debe detectar COP/sumario/año/período duplicados con identidades técnicas distintas.');
  assert.ok(sync.includes('buscarDuplicadoCOP(rem, Array.from(mapaFusion.values()))'),
    'La sincronización debe detectar un COP repetido aunque el sumario sea distinto.');
  assert.ok(sync.indexOf('await new Promise((resolve, reject) => {\n      txW.oncomplete') <
    sync.indexOf('const postResp = await fetch'),
    'La fusión local debe confirmarse antes de enviar el estado al servidor.');
});


test('el cálculo SHA-256 admite Blob sin arrayBuffer mediante FileReader', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.ok(source.includes('contenido instanceof Blob'));
  assert.ok(source.includes("typeof contenido.arrayBuffer === 'function'"),
    'No debe invocarse arrayBuffer sin comprobar que existe.');
  assert.ok(source.includes('lector.readAsArrayBuffer(contenido)'),
    'Debe existir una alternativa compatible con FileReader.');
});


test('la sincronización por endpoint revalida ediciones y eliminaciones tras la espera de red', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function sincronizarAhora(');
  const fin = source.indexOf('function notificarCambioBaseLocal(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la sincronización por endpoint.');
  const sync = source.slice(inicio, fin);
  const inicioFusion = sync.indexOf('const fusionados = Array.from(mapaFusion.values());');
  const finFusion = sync.indexOf('const postResp = await fetch', inicioFusion);
  assert.ok(inicioFusion >= 0 && finFusion > inicioFusion, 'No se pudo aislar la escritura final de la fusión.');
  const escritura = sync.slice(inicioFusion, finFusion);
  assert.ok(escritura.includes('db.transaction(["informes", "eliminaciones"], "readwrite")'),
    'La revalidación debe leer y escribir registros y eliminaciones en una única transacción.');
  assert.ok(escritura.includes('storeW.getAll()') && escritura.includes('txW.objectStore("eliminaciones").getAll()'),
    'La fusión debe releer los registros y tombstones después de la espera de red.');
  assert.ok(escritura.includes('identidadesEliminadas.has(identidad)'),
    'Una eliminación confirmada durante la espera de red debe impedir la resurrección.');
  assert.ok(escritura.includes('fechaActual >= fechaFusion'),
    'Una edición local más reciente o de igual marca temporal debe prevalecer sobre la instantánea remota.');
  assert.ok(escritura.includes('mismaIdentidadPericia(item, itemFusion)'),
    'La revalidación debe reconocer también el registro actual por identidad, aunque su ID haya cambiado.');
  assert.ok(escritura.includes('reqActuales.onerror') && escritura.includes('reqEliminacionesActuales.onerror'),
    'Un fallo al releer el estado local debe abortar la fusión en lugar de continuar con datos incompletos.');
});


test('toda importacion consulta y respeta tombstones dentro de la transaccion IndexedDB', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function importarBackupJSON(event)');
  assert.ok(inicio >= 0, 'No se pudo localizar el importador.');
  const importar = source.slice(inicio);
  assert.match(importar, /const completar = resultado =>[\s\S]*?event\.onComplete\(resultado\)/,
    'El importador debe devolver un resultado también cuando falla antes de abrir IndexedDB.');
  assert.match(importar, /event\.preparsedData !== undefined[\s\S]*?await leerJSONDesdeArchivo\(file\)/,
    'El importador debe aceptar un objeto ya parseado para evitar mantener dos árboles JSON del mismo respaldo.');
  assert.match(importar, /completar\(\{ ok: false, error: mensaje \}\)/,
    'Los errores de validación y preparación deben cerrar el flujo de restauración.');
  assert.match(importar, /db\.transaction\(usarStagingTemporal \? \["informes", "eliminaciones", "adjuntos", "importacionTemporal"\]/,
    'La importación desde archivo debe incluir staging en la misma transacción definitiva.');
  assert.match(importar, /db\.transaction\(usarStagingTemporal \? \[[\s\S]*?\] : \["informes", "eliminaciones", "adjuntos"\], "readwrite"\)/,
    'La ruta heredada también debe mantener la transacción atómica de informes, eliminaciones y adjuntos.');
  assert.ok(importar.includes("storeAdjuntos.index('periciaId').getAllKeys") &&
    importar.includes('(consultaAdjuntos.result || []).forEach(clave => storeAdjuntos.delete(clave))'),
    'La restauración debe retirar los adjuntos anteriores del destino antes de escribir el paquete nuevo.');
  assert.ok(importar.includes('const reqEliminaciones = tx.objectStore("eliminaciones").getAll()'),
    'La lectura de eliminaciones no debe depender de que sea una transferencia entre dispositivos.');
  assert.ok(importar.includes('eliminacionesLocales === null'),
    'La importación debe esperar a completar la lectura de tombstones.');
  assert.ok(importar.includes('datosAImportar = datos.filter(registro =>'),
    'Los respaldos manuales también deben filtrarse contra identidades eliminadas.');
  assert.ok(importar.includes('identidadesEliminadas.has(identidadDe(registro))'),
    'Una identidad eliminada no debe reincorporarse desde un respaldo histórico.');
  assert.ok(importar.includes('const claveNatural = obtenerClaveIdentidadPericia(item)'),
    'La importación debe detectar colisiones COP/sumario/año/período aun con identidad técnica distinta.');
  assert.ok(importar.includes('const mismaClaveNatural = claveNatural && existentes.find'),
    'Debe detectar una clave natural repetida con identidad técnica distinta.');
  assert.ok(importar.includes('buscarDuplicadoCOP(item, existentes)'),
    'La importación debe preservar como conflicto un COP repetido con otro sumario.');
  assert.ok(importar.includes('const copia = item.idConflictoOrigen != null && item.firmaConflictoOrigen'),
    'Una copia de conflicto ya identificada debe conservar su identidad original al restaurarse.');
  assert.ok(importar.includes('crearCopiaConflictoPericia(item, item.id, firma)'),
    'Una colisión nueva debe conservarse como copia de conflicto y no como alta normal.');
});

test('la sincronizacion Drive preserva como conflicto una identidad natural duplicada', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.ok(source.includes('const claveNatural = obtenerClaveIdentidadPericia(remoto)'),
    'Drive debe comparar la clave COP/sumario/año/período.');
  assert.ok(source.includes('const mismaClaveNatural = claveNatural && Array.from(mapa.values()).find'),
    'Drive debe detectar una colisión aunque los UUID sean distintos.');
  assert.ok(source.includes('buscarDuplicadoCOP(remoto, Array.from(mapa.values()))'),
    'Drive debe detectar un COP repetido aunque el sumario sea distinto.');
  const inicioFallback = source.indexOf('if (!estados.length)');
  const finFallback = source.indexOf('if (typeof validarEstructuraRegistroPericia', inicioFallback);
  assert.ok(inicioFallback >= 0 && finFallback > inicioFallback,
    'No se pudo localizar la sincronización inicial desde respaldo.');
  const fallback = source.slice(inicioFallback, finFallback);
  assert.ok(fallback.includes('normalizarEliminaciones(contenido.eliminadas)'),
    'La sincronización inicial debe incorporar los tombstones del respaldo integral.');
  assert.ok(source.includes('const copia = remoto.idConflictoOrigen != null && remoto.firmaConflictoOrigen'),
    'Drive debe preservar la identidad de una copia de conflicto que ya existía.');
  assert.ok(source.includes('const copia = crearCopiaConflictoPericia(remoto, remoto.id)'),
    'Drive debe conservar una nueva colisión como conflicto separado.');
});


test('las carpetas de exportacion y Drive usan el año de numeracion COP', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.ok(db.includes('const anio = typeof obtenerAnioNumeracionCOP === \'function\''),
    'La exportación individual debe priorizar el año de numeración guardado.');
  assert.ok(drive.includes('const anio = typeof obtenerAnioNumeracionCOP === \'function\''),
    'Las carpetas Drive deben usar el mismo año de numeración que la exportación individual.');
});


test('una transferencia truncada no se confirma y el receptor importa solo expedientes completos', () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  const inicio = source.indexOf('async function recibirMensaje(evento)');
  const fin = source.indexOf('function copiarCodigo', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el receptor de transferencias.');
  const receptor = source.slice(inicio, fin);
  assert.ok(receptor.includes('actual.recibidos !== actual.bytes.length'),
    'La recepción debe comprobar el tamaño exacto del expediente antes de importarlo.');
  assert.ok(receptor.includes("p[0] === 'ENDREC'"));
  assert.ok(receptor.includes('procesarPayloadRecibido(actual.bytes)'));
  assert.ok(receptor.includes("canal?.send('ACKREC|"));
  assert.ok(receptor.includes('BEGINREC'));
});

test('un respaldo truncado o con cantidad declarada incorrecta se rechaza antes de escribir', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function importarBackupJSON(event)');
  const fin = source.indexOf('let paquetesImportacion', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar la validación previa a la importación.');
  const validacion = source.slice(inicio, fin);
  assert.ok(source.includes('async function leerJSONDesdeArchivo(file)'));
  assert.ok(source.includes('new Response(file).json()'),
    'Los JSON individuales deben parsearse de forma nativa sin crear una cadena UTF-16 completa.');
  assert.match(validacion, /event\.preparsedData !== undefined[\s\S]*?await leerJSONDesdeArchivo\(file\)/,
    'El importador debe reutilizar datos preparseados o leer el archivo mediante el lector nativo.');
  assert.ok(validacion.includes('Number(datos.cantidad) !== datos.informes.length'),
    'La cantidad declarada debe coincidir con los registros reales.');
  assert.ok(validacion.includes('datos.every(validarEstructuraRegistroPericia)'),
    'Cada registro debe superar la validación estructural.');
  assert.ok(validacion.includes('if (!estructuraValida)'),
    'Un archivo incompleto debe detenerse antes de escribir en IndexedDB.');
});

test('reimportar una copia de conflicto conserva su identidad y evita crear otra copia', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function importarBackupJSON(event)');
  const importar = source.slice(inicio);
  assert.ok(importar.includes("String(registro.idConflictoOrigen ?? '') === String(item.id)"),
    'Debe reconocerse la copia de conflicto ya importada.');
  assert.ok(importar.includes('registro.firmaConflictoOrigen === firma'),
    'La firma del contenido debe formar parte de la deduplicación.');
  assert.ok(importar.includes('if (copiaConflicto) return'),
    'Una copia idéntica ya existente no debe volver a insertarse.');
});

test('identificadores heredados coincidentes se comparan antes de insertar una pericia nueva', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function importarBackupJSON(event)');
  const fin = source.indexOf('function ', inicio + 30);
  const importar = source.slice(inicio, fin > inicio ? fin : undefined);
  assert.ok(importar.includes('obtenerIdentidadLegadaPericia(registro)'),
    'Debe obtenerse una identidad de respaldo para registros históricos.');
  assert.ok(importar.includes('mismaIdentidadPericia(registro, item)'),
    'La identidad heredada debe compararse con los registros locales.');
  assert.ok(importar.includes('obtenerClaveIdentidadPericia(item)'),
    'La clave natural debe detectar expedientes equivalentes con UUID distintos.');
  assert.ok(importar.includes('crearCopiaConflictoPericia(item, item.id)'),
    'El contenido diferente debe preservarse como conflicto y no sobrescribirse.');
});


test('las funciones reales de identidad y conflicto preservan registros heredados', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const inicio = db.indexOf('function generarIdentificadorPericia()');
  const fin = db.indexOf('function obtenerPreferenciasCasoActual()', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar el conjunto de funciones de identidad.');

  let secuencia = 0;
  const sandbox = {
    window: { crypto: { randomUUID: () => 'fixture-' + (++secuencia) } },
    localStorage: { getItem: () => '1' },
    Date, Math, JSON, String, Array, Set, encodeURIComponent
  };
  const api = [
    'normalizarIdentificadorPericia',
    'obtenerClaveNaturalPericia',
    'obtenerClaveIdentidadPericia',
    'obtenerClaveUnicidadCOP',
    'buscarDuplicadoCOP',
    'obtenerIdentidadLegadaPericia',
    'obtenerFirmaPericia',
    'mismaIdentidadPericia',
    'crearCopiaConflictoPericia'
  ];
  vm.runInNewContext(
    db.slice(inicio, fin) + '\nglobalThis.__autoperitiaTest = {' +
      api.map(nombre => nombre + ': ' + nombre).join(',') + '};',
    sandbox
  );
  const identidad = sandbox.__autoperitiaTest;

  const base = {
    id: 101,
    numInforme: ' cop- 12 ',
    sumario: ' sum-44 ',
    fechaInformeInput: '2026-04-18',
    periodoNumeracionCOP: '2',
    textoFinal: 'Informe de prueba sintético'
  };
  assert.equal(identidad.obtenerClaveIdentidadPericia(base), 'COP- 12|SUM-44|2026|2');
  assert.equal(identidad.obtenerClaveNaturalPericia(base), 'COP- 12|SUM-44|2026');
  assert.equal(identidad.obtenerClaveUnicidadCOP(base), 'COP- 12|2026|2');

  const mismoCOPOtroSumario = { ...base, id: 202, sumario: 'SUM-99' };
  assert.equal(identidad.obtenerClaveUnicidadCOP(mismoCOPOtroSumario),
    identidad.obtenerClaveUnicidadCOP(base),
    'El sumario no habilita reutilizar un COP dentro del mismo año y período.');
  assert.equal(identidad.buscarDuplicadoCOP(base, [mismoCOPOtroSumario]), mismoCOPOtroSumario,
    'Un COP ya asignado debe bloquearse aunque el sumario sea diferente.');

  const otroPeriodoCOP = { ...base, id: 203, periodoNumeracionCOP: '3' };
  assert.equal(identidad.buscarDuplicadoCOP(base, [otroPeriodoCOP]), null,
    'Un período de numeración distinto debe conservar su independencia.');
  const copiaConflicto = {
    ...mismoCOPOtroSumario,
    id: 'copia-conflicto',
    idConflictoOrigen: String(base.id)
  };
  assert.equal(identidad.buscarDuplicadoCOP(base, [copiaConflicto]), null,
    'Una copia histórica de conflicto no debe impedir editar su registro de origen.');
  assert.equal(identidad.buscarDuplicadoCOP(copiaConflicto, [base]), null,
    'La revisión de una copia de conflicto no debe sobrescribir ni bloquear su origen.');

  const legadoA = { ...base, id: 201 };
  const legadoB = { ...base, id: 202 };
  legadoA.identidadRegistro = identidad.obtenerIdentidadLegadaPericia(legadoA);
  legadoB.identidadRegistro = identidad.obtenerIdentidadLegadaPericia(legadoB);
  assert.ok(legadoA.identidadRegistro.startsWith('legado:'));
  assert.equal(identidad.mismaIdentidadPericia(legadoA, legadoB), true,
    'Dos identificadores heredados con la misma clave natural deben reconocerse.');

  const explicitaA = { ...base, identidadRegistro: 'registro-a' };
  const explicitaB = { ...base, identidadRegistro: 'registro-b' };
  assert.equal(identidad.mismaIdentidadPericia(explicitaA, explicitaB), false,
    'Dos identidades explícitas distintas no deben fusionarse por compartir COP.');

  const otroPeriodo = { ...base, periodoNumeracionCOP: '3' };
  assert.equal(identidad.mismaIdentidadPericia(base, otroPeriodo), false,
    'Dos períodos de numeración distintos deben permanecer separados.');

  const firmaOriginal = identidad.obtenerFirmaPericia(base);
  assert.equal(identidad.obtenerFirmaPericia({ ...base }), firmaOriginal);
  assert.notEqual(identidad.obtenerFirmaPericia({ ...base, textoFinal: 'Contenido distinto' }), firmaOriginal);

  const copia = identidad.crearCopiaConflictoPericia(base, base.id);
  assert.notEqual(copia.id, base.id);
  assert.equal(copia.identidadRegistro, copia.id);
  assert.equal(copia.idConflictoOrigen, String(base.id));
  assert.equal(copia.firmaConflictoOrigen, firmaOriginal);
  assert.equal(copia.textoFinal, base.textoFinal);
});


test('el protocolo WebRTC usa ACK por expediente y no reconstruye un JSON global', () => {
  const source = fs.readFileSync('js/dispositivos.js', 'utf8');
  assert.match(source, /async function recibirMensaje\(evento\)/);
  assert.match(source, /async function procesarPayloadRecibido\(bytes\)/);
  assert.match(source, /actual\.recibidos !== actual\.bytes\.length/);
  assert.match(source, /await procesarPayloadRecibido\(actual\.bytes\)/);
  assert.match(source, /ACKREC\|/);
  assert.match(source, /const confirmacion = esperarConfirmacion\(secuencia\)/);
  assert.match(source, /const resultado = await confirmacion/);
  assert.match(source, /new Uint8Array\(tam\)/);
  assert.doesNotMatch(source, /new Uint8Array\(longitud\)/);
});


test('la restauración valida sellos SHA-256 y mantiene compatibilidad heredada', async () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const inicio = db.indexOf('function generarIdentificadorPericia()');
  const fin = db.indexOf('function aplicarPreferenciasCaso(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar el validador de integridad.');

  const sandbox = {
    window: { crypto: webcrypto },
    localStorage: { getItem: () => '1' },
    Date, Math, JSON, String, Array, Set, encodeURIComponent,
    TextEncoder, Uint8Array, setTimeout
  };
  const api = [
    'obtenerClaveNaturalPericia',
    'calcularHuellaSHA256',
    'calcularHuellaJSONSHA256',
    'validarEstructuraRegistroPericia',
    'verificarSelloIntegridadPericia'
  ];
  vm.runInNewContext(
    db.slice(inicio, fin) +
      '\nglobalThis.__integridadTest = {' +
      api.map(nombre => nombre + ': ' + nombre).join(',') + '};',
    sandbox
  );
  const integridad = sandbox.__integridadTest;

  const registro = {
    id: 'fixture-restauracion-1',
    identidadRegistro: 'peritia-fixture-1',
    numInforme: 'COP 14',
    sumario: 'SUM 22',
    fechaInformeInput: '2026-05-19',
    textoFinal: 'Informe sintético para prueba de integridad',
    fotos: [{ dataUrl: 'data:image/jpeg;base64,QUJD' }],
    vehiculosList: [],
    croquisElementos: []
  };
  assert.equal(integridad.validarEstructuraRegistroPericia(registro), true);
  assert.equal(integridad.validarEstructuraRegistroPericia({
    ...registro, fotos: [{ dataUrl: 'contenido-no-valido' }]
  }), false);

  const casosHash = [
    registro,
    { texto: 'Accidentología vial — señalización, fricción y vehículo 🚗', numeros: [0, -1, 1.25, 1e+21], anidado: { '2': 'dos', '10': 'diez', z: 'último' } },
    { original: 'A'.repeat(2_000_000) + 'á😀\\n\\t\\u0000' }
  ];
  for (const caso of casosHash) {
    const esperado = await integridad.calcularHuellaSHA256(JSON.stringify(caso));
    const incremental = await integridad.calcularHuellaJSONSHA256(caso);
    assert.equal(incremental, esperado, 'El SHA-256 incremental debe coincidir con JSON.stringify + SubtleCrypto.');
  }

  const huella = await integridad.calcularHuellaJSONSHA256(registro);
  const sello = {
    version: 1,
    algoritmo: 'SHA-256',
    huella,
    registroId: registro.id,
    identidadRegistro: registro.identidadRegistro,
    claveExpediente: integridad.obtenerClaveNaturalPericia(registro)
  };
  const verificado = await integridad.verificarSelloIntegridadPericia({
    ...registro, _integridad: sello
  });
  assert.equal(verificado.verificado, true);
  assert.equal(verificado.registro.textoFinal, registro.textoFinal);

  await assert.rejects(
    () => integridad.verificarSelloIntegridadPericia({
      ...registro, textoFinal: 'Contenido alterado', _integridad: sello
    }),
    /huella SHA-256/
  );
  await assert.rejects(
    () => integridad.verificarSelloIntegridadPericia({
      ...registro, _integridad: { ...sello, registroId: 'otro-id' }
    }),
    /identificador/
  );

  const heredado = await integridad.verificarSelloIntegridadPericia(registro);
  assert.equal(heredado.verificado, false,
    'Los respaldos anteriores al sello deben seguir siendo reconocidos como heredados.');
});


test('la hidratación documental verifica y reconstruye fotos originales y croquis', () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = source.indexOf('async function hidratarRegistroCompactoDrive(');
  const fin = source.indexOf('function escaparConsultaDrive(', inicio);
  const hidratacion = source.slice(inicio, fin);
  const inicioArchivo = source.indexOf('async function archivarPericiasEnDrive(');
  const finArchivo = source.indexOf('async function listarDocumentosDatosPorPericias(', inicioArchivo);
  const archivo = source.slice(inicioArchivo, finArchivo);
  assert.ok(inicio >= 0 && fin > inicio && inicioArchivo >= 0 && finArchivo > inicioArchivo);
  assert.ok(hidratacion.includes('calcularHuellaSHA256(textoManifiesto)'),
    'Debe verificarse la huella del manifiesto antes de leer sus anexos.');
  assert.ok(hidratacion.includes('referencia.version !== 1') &&
    hidratacion.includes("typeof referencia.archivoDatosId !== 'string'") &&
    hidratacion.includes("referencia.huellaCompleta || ''") &&
    !hidratacion.includes('return registroCompacto;'),
    'Una referencia documental ausente o incompleta debe detener la hidratación, nunca aceptar el registro compacto.');
  assert.ok(hidratacion.includes('calcularHuellaSHA256(blob)') &&
    hidratacion.includes('blob.size !== Number(adjunto.tamano)'),
    'Cada anexo debe validarse por SHA-256 y tamaño antes de reconstruirse.');
  assert.ok(hidratacion.includes("foto.dataUrlOriginal = dataUrl"),
    'La fotografía original debe recuperarse separada de su vista previa.');
  assert.ok(hidratacion.includes("registro.croquisFijadoDataUrl = dataUrl") &&
    hidratacion.includes("registro.fondoPlanoDataUrl = dataUrl"),
    'El croquis fijado y el fondo del plano deben recuperarse desde sus anexos.');
  assert.ok(hidratacion.includes('delete registro.referenciaAdjuntos') &&
    hidratacion.includes('huella.toLowerCase() !== referencia.huellaCompleta.toLowerCase()'),
    'El registro reconstruido debe recuperar su estructura original y superar la huella completa.');
  assert.ok(archivo.includes("guardarAdjunto(foto.dataUrlOriginal, 'foto-original'") &&
    archivo.includes("guardarAdjunto(registro.croquisFijadoDataUrl, 'croquis-fijado'"),
    'El archivado debe publicar originales fotográficos y croquis en el manifiesto.');
});


test('la importación real crea un conflicto una sola vez y no duplica la copia al reimportar', async () => {
  const dbSource = fs.readFileSync('js/db.js', 'utf8');
  const helperStart = dbSource.indexOf('function generarIdentificadorPericia()');
  const helperEnd = dbSource.indexOf('function aplicarPreferenciasCaso(', helperStart);
  const importStart = dbSource.indexOf('async function importarBackupJSON(event)');
  assert.ok(helperStart >= 0 && helperEnd > helperStart && importStart > helperEnd,
    'No se pudieron aislar los helpers y el importador reales.');

  let secuencia = 0;
  let registros = [{
    id: 70,
    identidadRegistro: 'identidad-local',
    numInforme: 'COP 31',
    sumario: 'SUM 8',
    fechaInformeInput: '2026-06-11',
    periodoNumeracionCOP: '1',
    actualizadoEn: 20,
    textoFinal: 'Versión local'
  }];
  const eliminaciones = [];
  const adjuntos = [];
  const alertas = [];
  let fallarSiguienteBorrado = false;
  let transaccionesIniciadas = 0;

  let txActual = null;
  let solicitudesPendientes = 0;
  const solicitud = resultado => {
    const req = { result: resultado };
    Object.defineProperty(req, 'onsuccess', {
      set(callback) {
        solicitudesPendientes++;
        queueMicrotask(() => {
          callback({ target: { result: resultado } });
          solicitudesPendientes--;
          if (solicitudesPendientes === 0 && txActual && !txActual.abortada) {
            queueMicrotask(() => txActual.oncomplete && txActual.oncomplete());
          }
        });
      }
    });
    return req;
  };
  const storeInformes = {
    getAll: () => solicitud(registros.map(item => ({ ...item }))),
    openCursor() {
      const req = {};
      Object.defineProperty(req, 'onsuccess', {
        set(callback) {
          solicitudesPendientes++;
          let indice = 0;
          const avanzar = () => queueMicrotask(() => {
            if (txActual?.abortada) return;
            if (indice >= registros.length) {
              callback({ target: { result: null } });
              solicitudesPendientes--;
              if (solicitudesPendientes === 0 && txActual && !txActual.abortada) {
                queueMicrotask(() => txActual.oncomplete && txActual.oncomplete());
              }
              return;
            }
            const cursor = {
              value: { ...registros[indice] },
              continue() { indice++; avanzar(); }
            };
            callback({ target: { result: cursor } });
          });
          avanzar();
        }
      });
      return req;
    },
    put(item) {
      const indice = registros.findIndex(actual => String(actual.id) === String(item.id));
      if (indice >= 0) registros[indice] = item;
      else registros.push(item);
    },
    delete(id) {
      registros = registros.filter(item => String(item.id) !== String(id));
      if (fallarSiguienteBorrado) {
        fallarSiguienteBorrado = false;
        throw new Error('fallo simulado durante el borrado');
      }
    }
  };
  const storeEliminaciones = {
    getAll: () => solicitud(eliminaciones.map(item => ({ ...item }))),
    put(item) { eliminaciones.push(item); }
  };
  const storeAdjuntos = {
    index(nombre) {
      return {
        getAllKeys(rango) {
          return solicitud(adjuntos.filter(item => String(item.periciaId) === String(rango.value))
            .map(item => item.clave));
        }
      };
    },
    delete(clave) {
      const indice = adjuntos.findIndex(item => item.clave === clave);
      if (indice >= 0) adjuntos.splice(indice, 1);
    },
    put(item) {
      const indice = adjuntos.findIndex(actual => actual.clave === item.clave);
      if (indice >= 0) adjuntos[indice] = item;
      else adjuntos.push(item);
    }
  };
  const baseDatos = {
    transaction() {
      transaccionesIniciadas++;
      solicitudesPendientes = 0;
      const snapshotRegistros = registros.map(item => ({ ...item }));
      const snapshotEliminaciones = eliminaciones.map(item => ({ ...item }));
      const snapshotAdjuntos = adjuntos.map(item => ({ ...item }));
      const tx = {
        abortada: false,
        objectStore(nombre) {
          if (nombre === 'informes') return storeInformes;
          if (nombre === 'eliminaciones') return storeEliminaciones;
          return storeAdjuntos;
        },
        abort() {
          tx.abortada = true;
          registros = snapshotRegistros;
          eliminaciones.splice(0, eliminaciones.length, ...snapshotEliminaciones);
          adjuntos.splice(0, adjuntos.length, ...snapshotAdjuntos);
          queueMicrotask(() => tx.onabort && tx.onabort());
        }
      };
      txActual = tx;
      return tx;
    }
  };
  class FakeFileReader {
    readAsText(archivo) {
      this.onload({ target: { result: archivo.contenido } });
    }
  }

  const sandbox = {
    window: {
      crypto: { randomUUID: () => 'fixture-conflicto-' + (++secuencia) },
      AutoPeritIAAdjuntosLocales: {
        async prepararRegistroParaPersistencia(registro) {
          return { registro: { ...registro }, adjuntos: [] };
        },
        reubicarRegistroPreparado(paquete, nuevoId) {
          return { registro: { ...paquete.registro, id: nuevoId }, adjuntos: paquete.adjuntos || [] };
        },
        eliminarAdjuntosEnTransaccion(tx, id) {
          const req = tx.objectStore('adjuntos').index('periciaId').getAllKeys({ value: String(id) });
          req.onsuccess = () => (req.result || []).forEach(clave => tx.objectStore('adjuntos').delete(clave));
          return req;
        }
      }
    },
    localStorage: { getItem: () => '1' },
    db: baseDatos,
    informeActualId: null,
    identidadPericiaActual: null,
    fotosPendientesProcesamiento: 0,
    FileReader: FakeFileReader,
    actualizarContadorBD() {},
    renderizarBD() {},
    notificarCambioBaseLocal() {},
    alert: mensaje => alertas.push(String(mensaje)),
    console: { error() {}, warn() {}, log() {} },
    Date, Math, JSON, String, Number, Array, Set, Object, encodeURIComponent,
    IDBKeyRange: { only: value => ({ value }) }, queueMicrotask
  };
  const readerStart = dbSource.indexOf('async function leerJSONDesdeArchivo(file)');
  const codigo = dbSource.slice(helperStart, helperEnd) +
    dbSource.slice(readerStart, importStart) +
    dbSource.slice(importStart) +
    '\nglobalThis.__importar = importarBackupJSON;';
  vm.runInNewContext(codigo, sandbox);

  const recibido = {
    id: 71,
    identidadRegistro: 'identidad-remota',
    numInforme: 'COP 31',
    sumario: 'SUM 8',
    fechaInformeInput: '2026-06-11',
    periodoNumeracionCOP: '1',
    actualizadoEn: 30,
    textoFinal: 'Versión recibida'
  };
  const ejecutarContenido = async contenido => {
    sandbox.__importar({
      target: { files: [{ contenido }], value: 'respaldo.json' }
    });
    await new Promise(resolve => setTimeout(resolve, 0));
  };
  const ejecutarImportacion = () => ejecutarContenido(JSON.stringify([recibido]));

  await ejecutarImportacion();
  assert.equal(registros.length, 2,
    alertas.join(' | ') || 'La versión recibida debe preservarse como una copia separada de conflicto.');
  const copia = registros.find(item => item.idConflictoOrigen === String(recibido.id));
  assert.ok(copia, 'Debe conservarse el identificador de origen del conflicto.');
  assert.equal(copia.firmaConflictoOrigen, sandbox.obtenerFirmaPericia(recibido));
  assert.match(alertas.at(-1), /1 conflictos conservados/);

  await ejecutarImportacion();
  assert.equal(registros.length, 2,
    'Reimportar el mismo contenido no debe crear una segunda copia de conflicto. Estado: ' + JSON.stringify(registros));
  assert.match(alertas.at(-1), /0 conflictos conservados/);

  const mismoCopOtroSumario = {
    ...recibido,
    id: 73,
    identidadRegistro: 'identidad-otro-sumario',
    sumario: 'SUM 99',
    actualizadoEn: 40,
    textoFinal: 'Versión recibida con sumario diferente'
  };
  await ejecutarContenido(JSON.stringify([mismoCopOtroSumario]));
  assert.equal(registros.length, 3,
    'Un COP repetido con otro sumario debe preservarse como conflicto separado.');
  assert.ok(registros.some(item => item.idConflictoOrigen === String(mismoCopOtroSumario.id)),
    'La colisión de numeración debe conservar su relación con el registro recibido.');
  await ejecutarContenido(JSON.stringify([mismoCopOtroSumario]));
  assert.equal(registros.length, 3,
    'Reimportar una colisión de COP no debe crear copias de conflicto duplicadas.');

  const transaccionesAntesDeErrores = transaccionesIniciadas;
  await ejecutarContenido('{JSON truncado');
  assert.equal(transaccionesIniciadas, transaccionesAntesDeErrores,
    'Un JSON truncado debe rechazarse antes de abrir una transacción.');
  assert.match(alertas.at(-1), /Archivo de respaldo inválido/i);

  await ejecutarContenido(JSON.stringify({
    aplicacion: 'AutoPeritIA', tipo: 'transferencia-dispositivos', version: 1,
    cantidad: 2, informes: [recibido], eliminadas: []
  }));
  assert.equal(transaccionesIniciadas, transaccionesAntesDeErrores,
    'Una cantidad declarada inconsistente debe rechazarse antes de escribir.');
  assert.match(alertas.at(-1), /cantidad declarada/i);

  await ejecutarContenido(JSON.stringify([{
    ...recibido, fotos: [{ dataUrl: 'imagen incompleta' }]
  }]));
  assert.equal(transaccionesIniciadas, transaccionesAntesDeErrores,
    'Un registro con estructura inválida debe rechazarse antes de escribir.');
  assert.match(alertas.at(-1), /estructura válida/i);

  eliminaciones.push({
    id: '71', identidadRegistro: 'identidad-remota', eliminadoEn: 100
  });
  sandbox.window.autoperitiaNormalizarEliminaciones = marcas => marcas;
  await ejecutarImportacion();
  assert.equal(registros.length, 3,
    'Un respaldo manual no debe resucitar la identidad eliminada ni borrar el conflicto independiente de otro sumario.');
  assert.match(alertas.at(-1), /Omitidos por eliminación: 1/);

  await ejecutarContenido(JSON.stringify({
    aplicacion: 'AutoPeritIA',
    tipo: 'transferencia-dispositivos',
    version: 1,
    cantidad: 0,
    informes: [],
    eliminadas: [{
      id: '70', identidadRegistro: 'identidad-local', eliminadoEn: 200
    }]
  }));
  assert.equal(registros.some(item => String(item.id) === '70'), false,
    'Una marca remota debe eliminar la copia local correspondiente.');
  assert.ok(eliminaciones.some(item => item.identidadRegistro === 'identidad-local'));
  assert.match(alertas.at(-1), /Eliminados por sincronización: 1/);

  registros.push({
    id: 72, identidadRegistro: 'identidad-rollback',
    numInforme: 'COP 32', sumario: 'SUM 9', fechaInformeInput: '2026-06-12',
    periodoNumeracionCOP: '1', textoFinal: 'Registro que debe sobrevivir al fallo'
  });
  const registrosAntesDelFallo = registros.map(item => ({ ...item }));
  const eliminacionesAntesDelFallo = eliminaciones.map(item => ({ ...item }));
  fallarSiguienteBorrado = true;
  await ejecutarContenido(JSON.stringify({
    aplicacion: 'AutoPeritIA',
    tipo: 'transferencia-dispositivos',
    version: 1,
    cantidad: 0,
    informes: [],
    eliminadas: [{ id: '72', identidadRegistro: 'identidad-rollback', eliminadoEn: 300 }]
  }));
  assert.deepEqual(registros, registrosAntesDelFallo,
    'Si falla una operación intermedia, IndexedDB debe revertir todos los cambios simulados.');
  assert.deepEqual(eliminaciones, eliminacionesAntesDelFallo,
    'La marca de eliminación también debe revertirse si la transacción se aborta.');
  assert.match(alertas.at(-1), /No se confirmó la importación/i);
});


test('sincronización y respaldos comparten un bloqueo exclusivo entre pestañas', async () => {
  const source = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = source.indexOf('  async function ejecutarOperacionDriveExclusiva(operacion) {');
  const fin = source.indexOf('  async function sincronizarConDrive(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar el bloqueo compartido de Drive.');

  const colas = new Map();
  const solicitudes = [];
  const sandbox = {
    navigator: {
      locks: {
        request(nombre, opciones, operacion) {
          solicitudes.push({ nombre, modo: opciones.mode });
          const anterior = colas.get(nombre) || Promise.resolve();
          const actual = anterior.then(operacion);
          colas.set(nombre, actual.catch(() => {}));
          return actual;
        }
      }
    },
    obtenerIdDispositivo: () => 'dispositivo-fixture',
    Promise
  };
  vm.runInNewContext(
    source.slice(inicio, fin) +
      '\nglobalThis.__bloquear = ejecutarOperacionDriveExclusiva;',
    sandbox
  );

  let liberarPrimera;
  const puerta = new Promise(resolve => { liberarPrimera = resolve; });
  const eventos = [];
  const primera = sandbox.__bloquear(async () => {
    eventos.push('inicio-primera');
    await puerta;
    eventos.push('fin-primera');
  });
  const segunda = sandbox.__bloquear(async () => {
    eventos.push('inicio-segunda');
    eventos.push('fin-segunda');
  });

  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(eventos, ['inicio-primera'],
    'La segunda operación no debe entrar mientras la primera conserva el bloqueo.');
  liberarPrimera();
  await Promise.all([primera, segunda]);

  assert.deepEqual(eventos, [
    'inicio-primera', 'fin-primera', 'inicio-segunda', 'fin-segunda'
  ]);
  assert.equal(solicitudes.length, 2);
  assert.ok(solicitudes.every(item =>
    item.nombre === 'autoperitia-drive-operacion-dispositivo-fixture' &&
    item.modo === 'exclusive'
  ));

  const syncWrapper = source.slice(
    source.indexOf('  async function sincronizarConDrive('),
    source.indexOf('  async function conectarDrive(')
  );
  const backupWrapper = source.slice(
    source.indexOf('  async function subirRespaldo('),
    source.indexOf('  async function listarRespaldos(')
  );
  assert.ok(syncWrapper.includes('ejecutarOperacionDriveExclusiva(() => ejecutarSincronizacionDrive'));
  assert.ok(backupWrapper.includes('ejecutarOperacionDriveExclusiva(() => ejecutarRespaldoDrive'));
});


test('la base local solicita persistencia del navegador e informa uso y cuota sin bloquear IndexedDB', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function actualizarEstadoAlmacenamientoLocal()');
  const fin = source.indexOf('function guardarConfigSync()', inicio);
  assert.ok(inicio >= 0 && fin > inicio,
    'No se encontró la rutina de protección del almacenamiento local.');
  const rutina = source.slice(inicio, fin);
  assert.match(rutina, /storage\.persisted\(\)/,
    'Debe consultar si el origen ya tiene almacenamiento persistente.');
  assert.match(rutina, /storage\.persist\(\)/,
    'Debe solicitar persistencia cuando el navegador todavía no la concedió.');
  assert.match(rutina, /storage\.estimate\(\)/,
    'Debe consultar uso y cuota cuando el navegador lo permita.');
  assert.match(rutina, /indicador\.dataset\.persistente/,
    'Debe exponer el estado de persistencia para la interfaz.');
  assert.match(source, /actualizarEstadoAlmacenamientoLocal\(\);/,
    'La comprobación debe ejecutarse al abrir IndexedDB.');
  assert.match(source, /QuotaExceededError/,
    'El guardado debe seguir informando cuando se agota la cuota local.');
});


test('Google Drive ofrece sincronización manual por defecto y modos automáticos explícitos', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  const html = fs.readFileSync('index.html', 'utf8');

  assert.match(drive, /const MODOS_SINCRONIZACION = \['manual', 'wifi', 'automatic'\]/);
  assert.match(drive, /return MODOS_SINCRONIZACION\.includes\(modo\) \? modo : 'manual'/,
    'Una instalación sin preferencia debe permanecer en modo manual.');
  assert.match(drive, /modo === 'automatic'\) return true/);
  assert.match(drive, /navigator\.connection\?\.type[^\n]*=== 'wifi'/,
    'El modo Wi-Fi no debe inferirse de la velocidad de red.');
  assert.match(drive, /if \(!puedeEjecutarSyncDriveEnSegundoPlano\(\) \|\| !token/,
    'Los cambios locales no deben programar sincronización si el modo no la permite.');
  assert.match(drive, /if \(obtenerModoSincronizacion\(\) === 'manual'\) return/,
    'El temporizador periódico debe quedar desactivado en modo manual.');
  assert.match(drive, /if \(modo === 'manual'\)[\s\S]*?clearInterval\(temporizadorSync\)/,
    'Cambiar a manual debe detener el temporizador.');
  assert.match(drive, /id="modoSincronizacionDrivePeritIA"/);
  assert.match(drive, /value="manual"/);
  assert.match(drive, /value="wifi"/);
  assert.match(drive, /value="automatic"/);
  assert.match(drive, /addEventListener\('click', sincronizarConDrive\)/,
    'La sincronización manual debe seguir disponible independientemente de la preferencia.');
  const gate = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(gate, /nube-drive\.js\?v=20261231-drive-lazy-attachments-v1/);
});


test('el indicador local advierte al aproximarse a la cuota de almacenamiento', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function actualizarEstadoAlmacenamientoLocal()');
  const fin = source.indexOf('function guardarConfigSync()', inicio);
  assert.ok(inicio >= 0 && fin > inicio);
  const rutina = source.slice(inicio, fin);
  assert.match(rutina, /porcentajeUso >= 90/,
    'Debe advertir cuando la ocupación estimada es crítica.');
  assert.match(rutina, /porcentajeUso >= 75/,
    'Debe advertir antes de alcanzar una ocupación crítica.');
  assert.match(rutina, /indicador\.dataset\.nivel = nivelAlmacenamiento/,
    'Debe exponer el nivel de ocupación para diagnóstico accesible.');
  assert.match(rutina, /Uso aproximado:/,
    'Debe mostrar el uso estimado cuando el navegador lo informa.');
});


test('la sincronización automática respeta conectividad y cambios de red', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  assert.match(drive, /if \(navigator\.onLine === false\) return false/,
    'No debe intentar sincronizar cuando el navegador informa que está sin conexión.');
  assert.match(drive, /window\.addEventListener\('online'/,
    'Debe reintentar cuando se restablece la conexión.');
  assert.match(drive, /navigator\.connection\.addEventListener\('change'/,
    'Debe reevaluar el modo Wi-Fi cuando cambia el tipo de red.');
});


test('IndexedDB v5 conserva el almacén binario y agrega staging aislado sin migrar ni borrar datos heredados', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const gate = fs.readFileSync('js/auth-gate.js', 'utf8');
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');

  assert.match(db, /indexedDB\.open\(nombreDBAutoPeritIA, 5\)/);
  assert.match(db, /createObjectStore\("adjuntos", \{ keyPath: "clave" \}\)/);
  assert.match(db, /createIndex\("periciaId", "periciaId"/);
  assert.match(db, /no migra,[\s\S]*?elimina ni reescribe pericias existentes/);
  assert.ok(gate.indexOf("'./js/adjuntos-local.js") < gate.indexOf("'./js/db.js"),
    'La capa binaria debe cargarse antes de inicializar IndexedDB.');
  assert.match(capa, /async function prepararRegistroParaPersistencia/);
  assert.match(capa, /async function guardarRegistroAtomico/);
  assert.match(capa, /async function hidratarRegistroDesdeAdjuntos/);
  assert.match(capa, /function eliminarAdjuntosEnTransaccion/);
  assert.match(capa, /calcularHuellaBlob/);
  assert.match(capa, /no se abrió parcialmente/i);
  assert.match(capa, /storeAdjuntos\.index\('periciaId'\)/, 'La consulta de adjuntos debe usar el índice por pericia.');
});

test('la capa binaria rechaza formatos no admitidos y exige referencias e integridad SHA-256', () => {
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  assert.ok(capa.includes('const MIME_PERMITIDOS = /^image\\/(?:jpeg|png|webp)$/i;'));
  assert.match(capa, /No se puede verificar el anexo/);
  assert.match(capa, /adjunto\.blob\.size !== Number\(adjunto\.tamano\)/);
  assert.match(capa, /huella\.toLowerCase\(\) !== String\(adjunto\.sha256/);
  assert.match(capa, /Falta un anexo o su metadata no coincide/);
});


test('el acceso por nombre de usuario usa un backend verificado y no expone el correo', () => {
  const portal = fs.readFileSync('clientes.html', 'utf8');
  const backend = fs.readFileSync('functions/index.js', 'utf8');
  const firebase = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
  const functionsPackage = JSON.parse(fs.readFileSync('functions/package.json', 'utf8'));

  assert.match(portal, /initializeAppCheck/);
  assert.match(portal, /ReCaptchaV3Provider/);
  assert.match(portal, /httpsCallable\(getFunctions\(app\), 'loginWithUsername'\)/);
  assert.match(portal, /signInWithCustomToken\(auth,resultado\.data\.customToken\)/);
  assert.match(portal, /Para recuperar la contraseña ingresá el correo electrónico registrado/);
  assert.match(backend, /enforceAppCheck:\s*true/);
  assert.match(backend, /accounts:signInWithPassword/);
  assert.match(backend, /accounts:lookup/);
  assert.match(backend, /authenticatedUser\?\.emailVerified !== true/);
  assert.match(backend, /profile\.status !== 'approved'/);
  assert.match(backend, /createCustomToken\(uid\)/);
  assert.match(backend, /No se pudo validar el acceso o la cuenta no está habilitada/);
  assert.doesNotMatch(backend, /return\s*\{\s*email\s*[,}]/);
  assert.equal(firebase.functions.source, 'functions');
  assert.equal(functionsPackage.engines.node, '22');
  assert.ok(functionsPackage.dependencies['firebase-admin']);
  assert.ok(functionsPackage.dependencies['firebase-functions']);
});


test('la hidratación por lotes recupera adjuntos antes de abrir, exportar o transferir', () => {
  const capa = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  const db = fs.readFileSync('js/db.js', 'utf8');
  const dispositivos = fs.readFileSync('js/dispositivos.js', 'utf8');
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');

  assert.match(capa, /async function leerAdjuntosPorPericia\(db, registros\)/);
  assert.match(capa, /const ids = \[\.\.\.new Set/);
  assert.match(capa, /db\.transaction\(\[STORE\], 'readonly'\)/);
  assert.match(capa, /async function hidratarRegistrosDesdeAdjuntos\(db, registros, opciones = \{\}\)/);
  assert.match(capa, /inicio \+= 2/);
  assert.match(capa, /hidratarRegistrosDesdeAdjuntos,/);
  assert.match(db, /req\.onsuccess = async \(\) => \{\s*let r;\s*try \{\s*r = await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistroDesdeAdjuntos/);
  assert.match(db, /const registro = await window\.AutoPeritIAAdjuntosLocales\.hidratarRegistroDesdeAdjuntos\(db, registroLeido, \{ incluirOriginales: true \}\)/);
  const inicioBackupMovil = db.indexOf('async function compartirBackupMovil()');
  const finBackupMovil = db.indexOf('async function importarBackupJSON(event)', inicioBackupMovil);
  assert.ok(inicioBackupMovil >= 0 && finBackupMovil > inicioBackupMovil);
  const backupMovil = db.slice(inicioBackupMovil, finBackupMovil);
  assert.match(backupMovil, /leerAdjuntosExportacion\(meta\.id\)/);
  assert.match(backupMovil, /crearArchivoAPX\(entradas\)/);
  assert.doesNotMatch(backupMovil, /hidratarRegistroDesdeAdjuntos\(/,
    'La transferencia APX toma los Blob locales sin convertirlos nuevamente a Base64.');
  assert.match(dispositivos, /hidratarRegistroDesdeAdjuntos\(db, local, \{ incluirOriginales: true \}\)/);
  const inicioDrive = drive.indexOf('async function obtenerInstantaneaLocalDrive()');
  const finDrive = drive.indexOf('function obtenerIdDispositivo()', inicioDrive);
  assert.ok(inicioDrive >= 0 && finDrive > inicioDrive);
  const snapshotDrive = drive.slice(inicioDrive, finDrive);
  assert.match(snapshotDrive, /openCursor\(\)/);
  assert.match(snapshotDrive, /instantanea\.manifiesto\.push/);
  assert.doesNotMatch(snapshotDrive, /hidratarRegistrosDesdeAdjuntos|objectStore\(['"]informes['"]\)\.getAll\(\)/,
    'La instantánea Drive debe conservar solo metadatos, no informes ni fotografías.');
  assert.match(drive, /async function leerRegistroParaRespaldoDrive\(id\)/);
});


test('la preparación Blob convierte imágenes, conserva huellas y no persiste Data URL', async () => {
  const source = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  class FakeFileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(value => { this.result = value; this.onload?.(); }, error => {
        this.error = error; this.onerror?.();
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(value => {
        this.result = 'data:' + blob.type + ';base64,' + Buffer.from(value).toString('base64');
        this.onload?.();
      }, error => { this.error = error; this.onerror?.(); });
    }
  }
  const windowStub = { crypto: webcrypto };
  const sandbox = {
    window: windowStub, Blob, FileReader: FakeFileReader, Buffer, atob, fetch: async url => ({ ok: true, blob: async () => new Blob([Buffer.from(String(url).split(',')[1] || '', 'base64')], { type: String(url).slice(5).split(';')[0] }) }),
    Uint8Array, Promise, Date, Error, String, Number, Array, Object, Map, Set,
    Math, encodeURIComponent, structuredClone
  };
  vm.runInNewContext(source, sandbox);
  const api = windowStub.AutoPeritIAAdjuntosLocales;
  const imagen = new Blob([Uint8Array.from([137,80,78,71,13,10,26,10])], { type: 'image/png' });
  const registroOriginal = {
    id: 'pericia-blob-1',
    fotos: [{ id: 'foto-1', dataUrl: imagen, dataUrlOriginal: imagen }],
    croquisFijadoDataUrl: imagen
  };
  const registroTemporal = {
    id: 'pericia-liberacion',
    fotos: [{ id: 'foto-liberacion', dataUrl: imagen, dataUrlOriginal: imagen }],
    croquisFijadoDataUrl: imagen
  };
  await api.prepararRegistroParaPersistencia(registroTemporal, { liberarDataUrlOrigen: true });
  assert.equal(registroTemporal.fotos[0].dataUrl, undefined);
  assert.equal(registroTemporal.fotos[0].dataUrlOriginal, undefined);
  assert.equal(registroTemporal.croquisFijadoDataUrl, undefined,
    'La importación debe liberar las cadenas Base64 ya convertidas a Blob.');

  const preparado = await api.prepararRegistroParaPersistencia(registroOriginal);
  const preparadoRepetido = await api.prepararRegistroParaPersistencia(registroOriginal);
  assert.strictEqual(preparadoRepetido.adjuntos[0].blob, preparado.adjuntos[0].blob,
    'El autoguardado debe reutilizar el Blob y su huella cuando la imagen no cambió.');
  assert.equal(preparado.registro.versionAlmacenamientoAdjuntos, 1);
  assert.equal(preparado.registro.fotos[0].dataUrl, undefined);
  assert.equal(preparado.registro.fotos[0].dataUrlOriginal, undefined);
  assert.equal(preparado.registro.croquisFijadoDataUrl, undefined);
  assert.equal(preparado.adjuntos.length, 3);
  assert.ok(preparado.adjuntos.every(item => item.blob instanceof Blob));
  assert.ok(preparado.adjuntos.every(item => /^[a-f0-9]{64}$/.test(item.sha256)));
  assert.equal(preparado.registro.fotos[0].referenciasAdjuntos['foto-preview'],
    preparado.adjuntos.find(item => item.rol === 'foto-preview').clave);
  const reubicado = api.reubicarRegistroPreparado(preparado, 'pericia-blob-2');
  assert.equal(reubicado.registro.id, 'pericia-blob-2');
  assert.ok(reubicado.adjuntos.every(item => item.periciaId === 'pericia-blob-2'));
  assert.equal(reubicado.registro.fotos[0].referenciasAdjuntos['foto-preview'],
    reubicado.adjuntos.find(item => item.rol === 'foto-preview').clave);
  assert.notEqual(reubicado.adjuntos[0].clave, preparado.adjuntos[0].clave);
  await assert.rejects(api.prepararRegistroParaPersistencia({
    id: 'pericia-invalida', fotos: [{ dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' }]
  }), /Data URL inválido|formato no admitido/);
});


test('guardarRegistroAtomico confirma o revierte informe y adjuntos como una sola unidad', async () => {
  const source = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  class FakeFileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(value => { this.result = value; this.onload?.(); }, error => {
        this.error = error; this.onerror?.();
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(value => {
        this.result = 'data:' + blob.type + ';base64,' + Buffer.from(value).toString('base64');
        this.onload?.();
      }, error => { this.error = error; this.onerror?.(); });
    }
  }
  const windowStub = { crypto: webcrypto };
  const sandbox = {
    window: windowStub, Blob, FileReader: FakeFileReader, Buffer, atob, fetch: async url => ({ ok: true, blob: async () => new Blob([Buffer.from(String(url).split(',')[1] || '', 'base64')], { type: String(url).slice(5).split(';')[0] }) }),
    Uint8Array, Promise, Date, Error, String, Number, Array, Object, Map, Set,
    Math, encodeURIComponent, structuredClone,
    IDBKeyRange: { only: value => ({ value }) }, queueMicrotask
  };
  vm.runInNewContext(source, sandbox);
  const api = windowStub.AutoPeritIAAdjuntosLocales;
  const imagen = 'data:image/png;base64,' + Buffer.from([137,80,78,71,13,10,26,10]).toString('base64');
  const registro = { id: 'atomico-1', fotos: [{ id: 'foto-1', dataUrl: imagen }] };
  const state = {
    informes: [{ id: 'otra-pericia', textoFinal: 'No tocar' }],
    adjuntos: [{ clave: 'adjunto-anterior', periciaId: 'atomico-1', rol: 'foto-preview' }]
  };
  let fallaEscritura = false;

  const db = {
    objectStoreNames: { contains: name => name === 'adjuntos' },
    transaction() {
      const snapshot = {
        informes: state.informes.map(item => ({ ...item })),
        adjuntos: state.adjuntos.slice()
      };
      let pendientes = 0;
      const tx = {
        abortada: false,
        objectStore(nombre) {
          if (nombre === 'informes') return {
            indexNames: { contains: () => false },
            getAll: () => crearSolicitud(state.informes.map(item => ({ ...item }))),
            openCursor() {
              const req = {};
              Object.defineProperty(req, 'onsuccess', {
                set(callback) {
                  pendientes++;
                  queueMicrotask(() => {
                    callback({ target: { result: null } });
                    pendientes--;
                    if (pendientes === 0 && !tx.abortada) queueMicrotask(() => tx.oncomplete?.());
                  });
                }
              });
              return req;
            },
            put(item) {
              const indice = state.informes.findIndex(actual => String(actual.id) === String(item.id));
              if (indice >= 0) state.informes[indice] = item;
              else state.informes.push(item);
            }
          };
          return {
            index: () => ({
              getAll: rango => crearSolicitud(state.adjuntos.filter(item => item.periciaId === rango.value))
            }),
            delete(clave) { state.adjuntos = state.adjuntos.filter(item => item.clave !== clave); },
            put(item) {
              if (fallaEscritura) throw new Error('fallo simulado de almacenamiento');
              const indice = state.adjuntos.findIndex(actual => actual.clave === item.clave);
              if (indice >= 0) state.adjuntos[indice] = item;
              else state.adjuntos.push(item);
            }
          };
        },
        abort() {
          if (tx.abortada) return;
          tx.abortada = true;
          state.informes = snapshot.informes;
          state.adjuntos = snapshot.adjuntos;
          queueMicrotask(() => tx.onabort?.());
        }
      };
      function crearSolicitud(resultado) {
        const req = { result: resultado, error: null };
        pendientes++;
        Object.defineProperty(req, 'onsuccess', {
          set(callback) {
            queueMicrotask(() => {
              callback({ target: req });
              pendientes--;
              if (pendientes === 0 && !tx.abortada) queueMicrotask(() => tx.oncomplete?.());
            });
          }
        });
        return req;
      }
      return tx;
    }
  };

  const guardado = await api.guardarRegistroAtomico(db, registro, () => true);
  assert.equal(guardado.guardado, true);
  assert.equal(state.informes.length, 2);
  const almacenado = state.informes.find(item => item.id === 'atomico-1');
  assert.equal(almacenado.versionAlmacenamientoAdjuntos, 1);
  assert.equal(almacenado.fotos[0].dataUrl, undefined);
  assert.equal(state.adjuntos.some(item => item.clave === 'adjunto-anterior'), false);
  assert.ok(state.adjuntos.some(item => item.periciaId === 'atomico-1' && item.blob instanceof Blob));

  const antesDelRechazo = {
    informes: state.informes.slice(),
    adjuntos: state.adjuntos.slice()
  };
  const rechazado = await api.guardarRegistroAtomico(db, registro, () => false);
  assert.equal(rechazado.guardado, false);
  assert.equal(JSON.stringify(state.informes), JSON.stringify(antesDelRechazo.informes));
  assert.deepEqual(
    state.adjuntos.map(item => ({ clave: item.clave, periciaId: item.periciaId, sha256: item.sha256 })),
    antesDelRechazo.adjuntos.map(item => ({ clave: item.clave, periciaId: item.periciaId, sha256: item.sha256 }))
  );

  fallaEscritura = true;
  await assert.rejects(api.guardarRegistroAtomico(db, registro, () => true), /fallo simulado/);
  assert.equal(JSON.stringify(state.informes), JSON.stringify(antesDelRechazo.informes));
  assert.deepEqual(
    state.adjuntos.map(item => ({ clave: item.clave, periciaId: item.periciaId, sha256: item.sha256 })),
    antesDelRechazo.adjuntos.map(item => ({ clave: item.clave, periciaId: item.periciaId, sha256: item.sha256 }))
  );
});

test('la sincronización Drive fusiona registros Blob con hidratación y persistencia atómica', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = drive.indexOf('async function ejecutarSincronizacionDrive(');
  const fin = drive.indexOf('function ejecutarOperacionDriveExclusiva', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el flujo principal de sincronización Drive.');
  const rutina = drive.slice(inicio, fin);

  assert.match(rutina, /const registrosLocales = await obtenerRegistrosLocales\(\)/);
  assert.doesNotMatch(rutina, /hidratarRegistrosDesdeAdjuntos\s*\(/,
    'Los adjuntos se recuperan individualmente al preparar los documentos de Drive.');
  assert.doesNotMatch(rutina, /La fusión de sincronización todavía no admite registros con adjuntos Blob/);
  assert.match(rutina, /prepararRegistroParaPersistencia\(registroIndexado\)/);
  assert.match(rutina, /db\.transaction\(\['informes', 'eliminaciones', 'adjuntos'\], 'readwrite'\)/);
  assert.match(rutina, /snapshotCoincide/);
  assert.match(rutina, /JSON\.stringify\(actualesPorId\.get\(id\)\) === JSON\.stringify\(item\)/);
  assert.match(rutina, /storeAdjuntos\.index\('periciaId'\)\.getAllKeys/);
  assert.match(rutina, /paquete\.adjuntos\.forEach\(adjunto => storeAdjuntos\.put\(adjunto\)\)/);
  assert.match(rutina, /adjuntos existentes permanecen intactos/);
  assert.match(rutina, /publicarEstadoDispositivo\(fusionadosActivos, carpetaId, eliminacionesActivas\)/);
});

test('el laboratorio IA respeta los proveedores y endpoints vigentes del adaptador', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const adapter = fs.readFileSync('js/ai-providers.js', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  assert.match(html, /aiProviderSelect/);
  assert.match(html, /value="openai">OpenAI · ChatGPT/);
  assert.match(html, /value="google">Google · Gemini/);
  assert.doesNotMatch(html, /value="anthropic"/,
    'No debe ofrecerse Anthropic si el adaptador no lo implementa.');
  assert.match(html, /probarConexionIA\(\)/);
  assert.match(adapter, /api\.openai\.com\/v1\/responses/);
  assert.match(adapter, /gpt-6\.1-terra/);
  assert.match(adapter, /generativelanguage\.googleapis\.com/);
  assert.match(adapter, /generativelanguage\.googleapis\.com\/v1beta\/interactions/);
  assert.match(adapter, /system_instruction: systemPrompt/);
  assert.match(adapter, /generation_config: \{ max_output_tokens: 16000 \}/);
  assert.match(adapter, /store: false/);
  assert.doesNotMatch(adapter, /api\.openai\.com\/v1\/chat\/completions/);
  assert.doesNotMatch(adapter, /api\.anthropic\.com\/v1\/messages/);
  assert.doesNotMatch(adapter, /autoperitia_ai_key_/,
    'No debe volver a exigirse el prefijo de persistencia heredado de claves.');
  assert.match(adapter, /SESSION_KEYS/);
  assert.match(core, /AutoPeritIAAI\.generate/);
  assert.match(html, /Modo de redacción exclusivamente textual/);
});

test('el corrector inteligente permite cancelar y limita la espera sin alterar el texto original', () => {
  const corrector = fs.readFileSync('js/corrector.js', 'utf8');
  const adapter = fs.readFileSync('js/ai-providers.js', 'utf8');
  assert.match(corrector, /new AbortController\(\)/);
  assert.match(corrector, /signal:\s*solicitud\.controller\.signal/);
  assert.match(corrector, /TIMEOUT_CORRECCION_MS\s*=\s*60000/);
  assert.match(corrector, /solicitud\.controller\.abort\(\)/);
  assert.match(corrector, /btnCancelarCorreccion/);
  assert.match(corrector, /document\.contains\(destinoCorreccion\)/);
  assert.match(corrector, /textoFuentePropuesta/);
  assert.match(adapter, /async function generate\(\{ provider, model, apiKey, systemPrompt, userPrompt, signal \}\)/);
});

test('la exportación reconoce títulos en texto plano y Markdown con puntuación final', () => {
  const exporter = fs.readFileSync('js/export.js', 'utf8');
  assert.ok(exporter.includes('const tituloPresentacion = l'));
  assert.ok(exporter.includes(".replace(/^\\*\\*(.*?)\\*\\*:?$/, '$1')"));
  assert.ok(exporter.includes(".replace(/^__(.*?)__:?$/, '$1')"));
  assert.ok(exporter.includes('tituloNormalizado = tituloPresentacion.toLocaleUpperCase'));
  assert.ok(exporter.includes('font-weight:bold; text-indent:0; margin-top:12pt; margin-bottom:6pt; text-transform:uppercase;'));
  assert.ok(exporter.includes('escapeHTML(tituloPresentacion)'));
});

test('la vista previa A4 se adapta al ancho móvil sin cambiar la salida física de exportación', () => {
  const mobile = fs.readFileSync('css/mobile-field.css', 'utf8');
  const exporter = fs.readFileSync('js/export.js', 'utf8');
  assert.match(mobile, /@media\s*\(max-width:\s*760px\)/);
  assert.match(mobile, /\.paper-sheet-scroll[\s\S]*?overflow-x:\s*hidden/);
  assert.match(mobile, /#hojaOficial\.paper-sheet[\s\S]*?width:\s*100%/);
  assert.match(mobile, /#hojaOficial\.paper-sheet,[\s\S]*?#hojaElevacion\.paper-sheet[\s\S]*?height:\s*auto/);
  assert.match(exporter, /@page\s+SectionInforme\s*\{\s*size:\s*21\.0cm\s+29\.7cm/);
  assert.match(exporter, /@page\s*\{\s*size:\s*A4\s+portrait/);
});


test('CI ejecuta contratos y reglas de seguridad en la rama Preview', () => {
  const syntaxWorkflow = fs.readFileSync('.github/workflows/app-syntax.yml', 'utf8');
  const rulesWorkflow = fs.readFileSync('.github/workflows/firestore-rules.yml', 'utf8');
  assert.match(syntaxWorkflow, /preview-source/);
  assert.match(syntaxWorkflow, /'css\/\*\*'/);
  assert.match(syntaxWorkflow, /workflow_dispatch/);
  assert.match(syntaxWorkflow, /node --test tests\/app-contract\.test\.js/);
  assert.match(rulesWorkflow, /preview-source/);
  assert.match(rulesWorkflow, /workflow_dispatch/);
  assert.match(rulesWorkflow, /emulators:exec --only firestore/);
});



test('Mis pericias es una vista independiente y amplía la búsqueda sin alterar Base / Sync', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  const db = fs.readFileSync('js/db.js', 'utf8');
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(html, /id="tab-mispericias"/);
  assert.match(html, /id="buscadorMisPericias"/);
  assert.match(html, /id="listaMisPericias"/);
  assert.match(html, /Base \/ Sync y respaldos/);
  assert.match(core, /'basedatos', 'mispericias'/);
  assert.match(core, /renderizarBD\('mispericias'\)/);
  assert.match(db, /function renderizarBD\(vista = 'basedatos'\)/);
  assert.match(db, /obtenerAnioNumeracionCOP\(r\)/);
  assert.match(db, /r\.fechaInformeInput/);
  assert.match(db, /r\.ocularDetalle/);
  assert.ok(db.includes('v?.dominio'));
  assert.match(db, /listaMisPericias/);
  assert.match(auth, /20261230-tools-v1/);
  assert.match(auth, /20261230-transfer-por-expediente-v1/);
});


test('Herramientas profesionales ofrece cálculo de escala, conversión, checklist y biblioteca local', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  const tools = fs.readFileSync('js/herramientas-periciales.js', 'utf8');
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(html, /id="tab-herramientas"/);
  assert.match(html, /id="escalaDenominador"/);
  assert.match(html, /id="medidaPlanoCm"/);
  assert.match(html, /id="medidaRealM"/);
  assert.match(html, /data-control-calidad/);
  assert.match(html, /data-termino-tecnico/);
  assert.match(core, /'mispericias', 'herramientas'/);
  assert.match(tools, /plan \* escala \/ 100/);
  assert.match(tools, /actualizarConversorUnidades/);
  assert.match(tools, /actualizarControlCalidad/);
  assert.match(tools, /filtrarBibliotecaTecnica/);
  assert.ok(auth.includes('herramientas-periciales.js?v=20261230-tools-v2'));
});


test('los modelos periciales personales mantienen versiones y aislamiento por cuenta', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const models = fs.readFileSync('js/modelos-periciales.js', 'utf8');
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(html, /id="selectorModeloPersonal"/);
  assert.match(html, /id="guardarModeloPersonal"/);
  assert.match(html, /id="nuevoModeloPersonal"/);
  assert.match(html, /id="selectorVersionModeloPersonal"/);
  assert.match(html, /id="restaurarVersionModeloPersonal"/);
  assert.match(html, /id="importarModeloPersonal"/);
  assert.match(models, /autoperitia_modelos_periciales_v1/);
  assert.match(models, /window\.autoperitiaStorageKey/);
  assert.ok(models.includes('const MAX_VERSIONES = 10;'));
  assert.ok(models.includes('const MAX_MODELOS = 12;'));
  assert.match(models, /restaurarVersionModeloPersonal/);
  assert.match(models, /AutoPeritIA\.ModeloPericialPersonal/);
  assert.ok(auth.includes('modelos-periciales.js?v=20261230-modelos-v6'));
});


test('el feedback beta es voluntario y no transmite identificadores personales', () => {
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  const rules = fs.readFileSync('firebase/firestore.rules', 'utf8');
  const inicio = auth.indexOf('function instalarReporteBeta()');
  const fin = auth.indexOf('async function validarCuenta', inicio);
  assert.ok(inicio >= 0 && fin > inicio);
  const flujo = auth.slice(inicio, fin);
  assert.match(flujo, /betaReportPrivacyConsent/);
  assert.match(flujo, /privacyConsent:\s*true/);
  assert.doesNotMatch(flujo, /username:/);
  assert.doesNotMatch(flujo, /displayName:/);
  assert.doesNotMatch(flujo, /\n\s*uid,/);
  assert.match(rules, /Beta feedback: envío voluntario y sin identificadores de cuenta/);
  assert.match(rules, /request\.resource\.data\.privacyConsent == true/);
  assert.doesNotMatch(rules.slice(rules.indexOf('match \/betaReports'), rules.indexOf('// Plans and quotas')), /'uid'|'username'|'displayName'/);
});

test('los modelos personales admiten importación DOCX/PDF y sincronización privada', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  const models = fs.readFileSync('js/modelos-periciales.js', 'utf8');
  const importer = fs.readFileSync('js/modelos-importador.js', 'utf8');
  const rules = fs.readFileSync('firebase/firestore.rules', 'utf8');
  assert.match(html, /id="archivoModeloDocumento"/);
  assert.match(html, /id="crearModeloDesdeDocumento"/);
  assert.match(html, /id="sincronizarModelosPersonales"/);
  assert.match(importer, /mammoth/);
  assert.match(importer, /pdfjsLib/);
  assert.match(importer, /arrayBuffer\(\)/);
  assert.match(importer, /no se envía a Firebase/);
  assert.match(models, /importarDesdeDocumento/);
  assert.match(models, /combinarBibliotecas/);
  assert.match(models, /nube\.fusionar/);
  assert.match(auth, /runTransaction/);
  assert.ok(auth.includes('modelos-importador.js?v=20261230-importador-v1'));
  assert.match(auth, /tenants', uidSeguro, 'settings', 'personalModels'/);
  assert.match(rules, /match \/tenants\/\{uid\}\/settings\/\{document=\*\*\}/);
});


test('la biblioteca de conocimiento es personal, trazable y recupera solo fichas validadas', () => {
  const library = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(auth, /biblioteca-conocimiento\.js\?v=20261231-methodology-v16/);
  assert.match(core, /AutoPeritIABiblioteca\?\.retrieve\?\.\(datosUsuario, 'redaccion'\)/);
  assert.match(library, /function recuperar\(texto, tarea = 'redaccion'\)/);
  assert.match(library, /categoriesAllowed = tarea === 'consulta'/);
  assert.match(library, /item\.status === 'validado'/);
  assert.match(library, /window\.autoperitiaStorageKey/);
  assert.match(library, /Fuente:/);
  assert.match(library, /MAX_ENTRIES = 300/);
  assert.match(html, /id="tab-biblioteca"/);
  assert.match(html, /name="verifiedAt" type="date"/);
  assert.match(html, /value="pendiente" selected/);
  assert.match(html, /Marco normativo de la función pericial/);
  assert.match(html, /Plazos vinculados a la actuación pericial/);
  for (const id of [
    'legal-caba-2303-designacion','legal-caba-2303-conservacion-dictamen',
    'legal-caba-2303-reserva','legal-cppf-caba-implementacion'
  ]) {
    assert.match(library, new RegExp("id:'" + id + "'[^\\n]*status:'validado'"));
    assert.match(library, new RegExp("id:'" + id + "'[^\\n]*verifiedAt:'2026-12-30'"));
  }
  for (const id of [
    'tech-calzada','tech-carril','tech-banquina','tech-interseccion',
    'tech-sentido-circulacion','tech-orientacion-vehicular','tech-posicion-relativa',
    'tech-punto-referencia','tech-marca-arrastre','tech-marca-roce','tech-rayado',
    'tech-fisura','tech-fragmentacion','tech-pliegue','tech-intrusion',
    'tech-desalineacion','tech-medicion','tech-registro-fotografico',
    'razonamiento-trazabilidad','razonamiento-medicion','razonamiento-limitacion',
    'razonamiento-reproducibilidad'
  ]) assert.ok(library.includes("id:'" + id + "'"), 'Falta ficha base: ' + id);
});

test('el flujo principal tiene tres etapas y conserva el croquis como módulo independiente', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  assert.match(html, /Etapa 1 de 3 · Informe técnico/);
  assert.match(html, /cambiarTab\('croquis', this\).*fuera del flujo principal/);
  assert.match(core, /const orden = \['editor', 'anexo', 'elevacion'\]/);
  assert.doesNotMatch(core, /croquis: \['Croquis vectorial'/);
  assert.match(core, /'croquis', 'elevacion'/);
});


test('la recuperación de biblioteca excluye fichas pendientes y admite solo las validadas', () => {
  const source = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  const storage = new Map();
  let uuid = 0;
  const windowStub = {
    autoperitiaStorageKey: key => 'cuenta-prueba_' + key,
    crypto: { randomUUID: () => 'id-prueba-' + (++uuid) }
  };
  const documentStub = { readyState: 'loading', addEventListener() {} };
  const sandbox = {
    window: windowStub,
    document: documentStub,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    Date, String, Object, Array, Set, Map, Math, JSON, Error
  };
  vm.runInNewContext(source, sandbox);
  const api = windowStub.AutoPeritIABiblioteca;
  assert.ok(api.list().length >= 23);
  assert.ok(api.list().some(item => item.id === 'legal-ley-27063' && item.status === 'pendiente'));
  assert.match(api.list().find(item => item.id === 'legal-ley-23984').summary, /fue derogada/);
  assert.doesNotMatch(api.retrieve('Ley Nacional 24.449 tránsito'), /Ley Nacional 24\.449/);
  api.add({
    category: 'normativa', title: 'Norma de prueba', summary: 'Regla procesal simulada',
    source: 'Fuente oficial simulada', jurisdiction: 'CABA', status: 'pendiente'
  });
  assert.doesNotMatch(api.retrieve('Norma de prueba'), /Norma de prueba/);
  api.add({
    category: 'normativa', title: 'Norma validada de prueba', summary: 'Regla procesal simulada',
    source: 'https://example.invalid/fuente-oficial', jurisdiction: 'CABA', verifiedAt: '2026-12-30', status: 'validado'
  });
  assert.doesNotMatch(api.retrieve('Norma validada de prueba'), /Norma validada de prueba/);
  assert.match(api.retrieve('Norma validada de prueba', 'consulta'), /Norma validada de prueba/);
  assert.throws(() => api.add({
    category: 'plazos', title: 'Plazo sin fuente', summary: 'Regla sin respaldo',
    source: 'Referencia sin URL', jurisdiction: 'CABA', status: 'validado'
  }), /fuente|categoría|contenido/i);
  const plazo = api.add({
    category: 'plazos', title: 'Plazo procesal estructurado', summary: 'Plazo de ejemplo para prueba.',
    source: 'https://example.invalid/plazo', jurisdiction: 'CABA', verifiedAt: '2026-12-30',
    article: 'art. 137', duration: '3', durationUnit: 'días hábiles',
    trigger: 'notificación válida', computation: 'Aplicar únicamente regla expresamente verificada.',
    status: 'validado'
  });
  assert.match(api.retrieve('Plazo procesal estructurado', 'consulta'), /Duración: 3 días hábiles/);
  assert.match(api.retrieve('Plazo procesal estructurado', 'consulta'), /Inicio del cómputo: notificación válida/);
  const ficha = api.add({
    category: 'glosario', title: 'Ficha versionable', summary: 'Primera versión',
    source: 'Fuente técnica', status: 'pendiente'
  });
  const versionada = api.update(ficha.id, {
    category: 'glosario', title: 'Ficha versionable', summary: 'Segunda versión',
    source: 'Fuente técnica revisada', status: 'validado'
  });
  assert.equal(versionada.version, 2);
  assert.equal(versionada.history.length, 1);
  assert.equal(versionada.history[0].summary, 'Primera versión');
  assert.match(api.retrieve('Ficha versionable'), /Segunda versión/);
  assert.equal(api.remove(ficha.id), true);
  assert.equal(api.list().some(item => item.id === ficha.id), false);
  assert.ok(storage.has('cuenta-prueba_autoperitia_biblioteca_conocimiento_v1'));
});

test('la navegación agrupa gestión y conserva módulos independientes sin exponer croquis como etapa', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /summary>🗂️ Gestión y recursos/);
  assert.match(html, /summary>🧩 Módulos independientes/);
  assert.match(html, /id="navBibliotecaConocimiento"/);
  assert.match(html, /id="navBaseSync"/);
  assert.match(html, /id="navMisPericias"/);
  assert.match(html, /id="navHerramientas"/);
  assert.match(html, /cambiarTab\('croquis', this\).*fuera del flujo principal/);
});


test('el informe y las fotografías agrupan las opciones secundarias sin retirar sus acciones', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const styles = fs.readFileSync('css/workspace-redesign.css', 'utf8');
  assert.match(html, /<details class="contextual-options">\s*<summary>＋ Notas adicionales y dictado de campo/);
  assert.match(html, /id="notasExtra"/);
  assert.match(html, /<summary>Más exportaciones y anexos/);
  assert.match(html, /descargarWordSoloAnexo\(\)/);
  assert.match(html, /descargarWordSoloCroquis\(\)/);
  assert.match(html, /<details class="contextual-options photo-layout-settings">/);
  assert.match(html, /id="fotosPorPagina"/);
  assert.match(html, /id="altoFotoMM"/);
  assert.match(html, /id="columnasFoto"/);
  assert.match(styles, /\.contextual-options/);
});


test('la consulta jurídico-documental IA se limita a fichas validadas y advierte privacidad', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const library = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  assert.match(html, /id="consultaBibliotecaPregunta"/);
  assert.match(html, /id="btnConsultarBiblioteca"/);
  assert.match(html, /id="consultaBibliotecaResultado"/);
  assert.match(html, /No ingreses datos identificatorios, información reservada/);
  assert.match(library, /async function consultarIA\(\)/);
  assert.match(library, /Respondé exclusivamente con el contenido de las fichas validadas/);
  assert.match(library, /No uses memoria general/);
  assert.match(library, /No calcules vencimientos sin fecha inicial/);
  assert.match(library, /signal: controller\.signal/);
});


test('la biblioteca permite importar PDF y DOCX localmente sin convertirlos en conocimiento validado', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const library = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  const importer = fs.readFileSync('js/modelos-importador.js', 'utf8');
  assert.match(html, /id="archivoBibliotecaDocumento"/);
  assert.match(html, /accept="\.pdf,\.docx/);
  assert.match(html, /id="estadoImportacionBiblioteca"/);
  assert.match(library, /async function importarDocumento\(event\)/);
  assert.match(library, /AutoPeritIAImportador\?\.leerTexto/);
  assert.match(library, /status: item\.status \|\| 'pendiente'/);
  assert.match(importer, /async function leerTextoDocumento\(archivo\)/);
  assert.match(importer, /leerTexto: leerTextoDocumento/);
  assert.match(importer, /MAX_FILE_BYTES = 12 \* 1024 \* 1024/);
});


test('la auditoría estática no detecta IDs duplicados ni handlers inline sin función', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'No debe haber IDs HTML duplicados.');
  const scripts = fs.readdirSync('js').filter(name => name.endsWith('.js'))
    .map(name => fs.readFileSync('js/' + name, 'utf8')).join('\n');
  const handlers = new Set();
  for (const match of html.matchAll(/\bon(?:click|change|input|keydown)="([^"]+)"/g)) {
    for (const call of match[1].matchAll(/(?:^|[;{]\s*|\s)([A-Za-z_$][\w$]*)\s*\(/g)) {
      if (!['if','function','return','document','window','setTimeout','clearTimeout','alert','confirm','console','new'].includes(call[1])) handlers.add(call[1]);
    }
  }
  for (const name of handlers) {
    const declaration = new RegExp('function\\s+' + name + '\\s*\\(|window\\.' + name + '\\s*=|(?:const|let|var)\\s+' + name + '\\s*=');
    assert.match(scripts, declaration, 'Handler sin implementación detectable: ' + name);
  }
  assert.ok(handlers.size >= 50, 'La auditoría debe abarcar el conjunto de controles inline.');
});

test('la hoja de estilos mantiene reglas adaptativas para escritorio, tablet y móvil', () => {
  const styles = fs.readFileSync('css/workspace-redesign.css', 'utf8');
  const base = fs.readFileSync('css/styles.css', 'utf8');
  const mobile = fs.readFileSync('css/mobile-field.css', 'utf8');
  assert.match(styles, /@media \(min-width: 1240px\)/);
  assert.match(styles, /@media \(min-width: 761px\) and \(max-width: 1239px\)/);
  assert.match(styles, /@media \(max-width: 760px\)/);
  assert.match(base, /@media \(max-width: 720px\)/);
  assert.match(mobile, /max-width:420px/);
  assert.match(mobile, /max-width:760px/);
});


test('la biblioteca personal permite editar, versionar y eliminar fichas propias', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const library = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  assert.match(html, /id="cancelarEdicionFichaBiblioteca"/);
  assert.match(library, /function actualizarFicha\(id, item\)/);
  assert.match(library, /function eliminarFicha\(id\)/);
  assert.match(library, /function cargarEdicion\(id\)/);
  assert.match(library, /form\.elements\.status\.value = entry\.status === 'validado' \? 'pendiente' : entry\.status/);
  assert.match(library, /history: \[\.\.\.\(Array\.isArray\(old\.history\)/);
  assert.match(library, /slice\(-10\)/);
  assert.match(library, /requiereVerificacion/);
  assert.match(library, /fuentePrimaria/);
  assert.match(library, /fechaVerificada/);
  assert.match(library, /item\.scope === 'personal'/);
});


test('documentación y cierre separa datos de remisión y vista previa sin cambiar sus controles', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const styles = fs.readFileSync('css/workspace-redesign.css', 'utf8');
  assert.match(html, /class="elevacion-workspace"/);
  assert.match(html, /id="elevacionDatosTitle"/);
  assert.match(html, /id="elevacionVistaTitle"/);
  for (const id of ['elevDia','elevMes','elevAnio','cantFojas','elevacionResumenVehiculos','hojaElevacion','vistaNotaElevacion']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(styles, /\.elevacion-workspace/);
  assert.match(styles, /@media \(max-width:1100px\)/);
});


test('las fichas de plazos exigen disposición, duración, evento inicial y regla de cómputo', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const library = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  for (const name of ['article','duration','durationUnit','trigger','computation']) {
    assert.match(html, new RegExp('name="' + name + '"'));
  }
  assert.match(library, /item\.category === 'plazos' && item\.status === 'validado'/);
  assert.match(library, /item\.computation/);
  assert.match(html, /Regla de cómputo, suspensiones y excepciones/);
});


test('la biblioteca y el motor IA se limitan a la función técnico-científica pericial', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const library = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  const knowledge = fs.readFileSync('js/ai-accidentologia-knowledge.js', 'utf8');
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(html, /Biblioteca técnico-pericial y marco jurídico aplicable/);
  assert.match(html, /Marco normativo de la función pericial/);
  assert.match(html, /Jurisprudencia sobre función pericial/);
  assert.match(html, /Plazos vinculados a la actuación pericial/);
  assert.match(html, /no brinda estrategia judicial ni sustituye decisiones de fiscales o magistrados/i);
  assert.match(library, /El operador actúa como auxiliar técnico, no como magistrado, fiscal ni director del proceso/);
  assert.match(library, /Excluí estrategia litigiosa, valoración jurisdiccional/);
  assert.match(library, /solo se utilizan para identificar obligaciones, garantías y condiciones que afecten directamente la actuación del auxiliar técnico/);
  assert.match(knowledge, /El perito no es magistrado, fiscal, órgano decisor ni director del proceso/);
  assert.match(knowledge, /No redactes como abogado litigante ni como representante de una parte/);
  assert.match(knowledge, /designación, convocatoria, acceso, examen, preservación de elementos/);
  assert.ok(library.includes('plazo de tres días del art. 137 corresponde a la facultad de las partes'));
  assert.ok(library.includes('Resolución 186/2026'));

  assert.ok(auth.includes('ai-accidentologia-knowledge.js?v=20261230-pericial-scope-v2'));
  assert.ok(auth.includes('biblioteca-conocimiento.js?v=20261231-methodology-v16'));
});


test('la biblioteca amplía metodología de inspección, fotografía, medición y bibliografía trazable', () => {
  const library = fs.readFileSync('js/biblioteca-conocimiento.js', 'utf8');
  const methodology = [
    'razonamiento-inspeccion-sistematica',
    'razonamiento-fotografia-secuencia',
    'razonamiento-escala-plano-fotografico',
    'razonamiento-integridad-originales-imagen',
    'razonamiento-medicion-incertidumbre',
    'razonamiento-fotogrametria-alcance',
    'razonamiento-descripcion-danos-estructurada',
    'razonamiento-referencia-espacial-croquis',
    'razonamiento-revision-documental',
    'metodo-identificacion-rodado',
    'metodo-condiciones-examen',
    'metodo-inspeccion-por-sectores',
    'metodo-descripcion-componente',
    'metodo-orientacion-dano',
    'metodo-dimension-dano',
    'metodo-referencia-medicion',
    'metodo-incertidumbre-medicion',
    'metodo-fotografia-dano',
    'metodo-correlacion-foto-descripcion',
    'metodo-sector-no-examinado',
    'metodo-dato-fuente',
    'metodo-control-coherencia-danos'
  ];
  const bibliography = [
    'bibliografia-iso-21043-2-2018',
    'bibliografia-iso-21043-4-2025',
    'bibliografia-iso-21043-5-2025',
    'bibliografia-swgde-fotografia-2025',
    'bibliografia-swgde-fotogrametria-v12',
    'bibliografia-osac-fotogrametria-2021',
    'bibliografia-nist-trazabilidad-metrologica',
    'bibliografia-swgde-imagen-forense-2025'
  ];
  for (const id of [...methodology, ...bibliography]) {
    assert.ok(library.includes("id:'" + id + "'"), 'Falta ficha: ' + id);
  }
  assert.match(library, /La escala documenta tamaño relativo; no convierte por sí sola/);
  assert.match(library, /la trazabilidad corresponde al resultado/);
  assert.match(library, /Un hash ayuda a controlar identidad e integridad digital, pero no acredita por sí solo autenticidad/);
  assert.match(library, /Referencia técnica internacional; no normativa jurídica argentina/);
  assert.match(library, /status:'validado', scope:'institucional'/);
});


test('la importación de fotografías decodifica Data URL sin copias atob/Uint8Array', () => {
  const attachments = fs.readFileSync('js/adjuntos-local.js', 'utf8');
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(attachments, /async function dataUrlABlob\(dataUrl\)/);
  assert.match(attachments, /const respuesta = await fetch\(normalizado\)/);
  assert.match(attachments, /await respuesta\.blob\(\)/);
  assert.match(attachments, /await dataUrlABlob\(dataUrl\)/);
  assert.doesNotMatch(attachments, /const binario = atob\(/);
  assert.match(auth, /adjuntos-local\.js\?v=20261230-memory-decode-v3/);
});


test('el lector JSON nativo conserva el array individual y rechaza archivos dañados', async () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function leerJSONDesdeArchivo(file)');
  const fin = source.indexOf('async function importarBackupJSON(event)', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el lector JSON.');
  const sandbox = { Response, Blob, JSON, Promise, Error };
  vm.runInNewContext(source.slice(inicio, fin) + '\nglobalThis.__leer = leerJSONDesdeArchivo;', sandbox);
  const contenido = '[{"id":1,"texto":"comilla \\" interna","fotos":[{"dataUrl":"data:image/jpeg;base64,AAAA"}]}]';
  const archivo = new Blob([contenido], { type: 'application/json' });
  const resultado = await sandbox.__leer(archivo);
  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].texto, 'comilla " interna');
  assert.equal(resultado[0].fotos[0].dataUrl, 'data:image/jpeg;base64,AAAA');
  const corrupto = new Blob(['[{"id":1}'], { type: 'application/json' });
  await assert.rejects(() => sandbox.__leer(corrupto));
});

test('el sello v2 verifica metadatos y huellas individuales de los anexos', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  assert.match(source, /function proyectarRegistroParaIntegridad\(registro\)/);
  assert.match(source, /delete metadatos\.dataUrl/);
  assert.match(source, /function crearManifiestoAdjuntos\(paquete\)/);
  assert.match(source, /function verificarManifiestoAdjuntos\(sello, paquete\)/);
  assert.match(source, /sello\.version === 1[\s\S]*JSON\.stringify\(registro\)/);
  assert.match(source, /version: 2,[\s\S]*adjuntos: crearManifiestoAdjuntos\(paqueteIntegridad\)/);
});

test('el cómputo de fojas no suma las vueltas del informe y sí cada hoja de anexo', () => {
  const source = fs.readFileSync('js/export.js', 'utf8');
  const inicio = source.indexOf('function calcularFojasUtiles(');
  const fin = source.indexOf('function recalcularFojasTotales(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el cálculo aislado de fojas útiles.');
  const sandbox = { Math, Number };
  vm.runInNewContext(source.slice(inicio, fin) +
    '\nglobalThis.__calcularFojasUtiles = calcularFojasUtiles;', sandbox);
  const calcular = sandbox.__calcularFojasUtiles;

  assert.equal(calcular(4, 0), 2, 'Cuatro caras del informe equivalen a dos fojas, sin sumar las vueltas.');
  assert.equal(calcular(4, 1), 3, 'La primera hoja del anexo continúa en la foja tres.');
  assert.equal(calcular(4, 2), 4, 'Dos hojas fotográficas continúan en las fojas tres y cuatro.');
  assert.equal(calcular(4, 3), 5, 'El croquis, si se agrega, suma una hoja correlativa más.');
  assert.equal(calcular(3, 1), 3, 'Tres caras del informe ocupan dos fojas y el anexo comienza en la tercera.');
  assert.equal(calcular(1, 0), 1, 'El informe conserva al menos una foja.');
  assert.ok(source.includes('paginasFotosSeleccionadas + paginasCroquisSeleccionadas'));
  assert.equal(source.includes('Math.ceil(totalCarasImpresas / 2)'), false);
});

test('la firma profesional se construye en dos líneas con los datos del perfil autenticado', () => {
  const source = fs.readFileSync('js/core.js', 'utf8');
  const inicio = source.indexOf('function obtenerPerfilProfesionalActivo()');
  const fin = source.indexOf('function construirPresentacionProfesionalInforme()', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el generador de firma profesional.');
  const sandbox = {
    window: {
      AUTOPERITIA_PERFIL: {
        hierarchy: 'Oficial Mayor',
        legajo: '11500',
        professionalName: 'Zurita Lionel Nicolas',
        professionalTitle: 'Tec. Superior en Criminalística',
        specialization: 'Accidentología Vial'
      }
    }
  };
  vm.runInNewContext(source.slice(inicio, fin) +
    '\nglobalThis.__firma = obtenerFirmaProfesionalActual();', sandbox);
  assert.equal(
    sandbox.__firma,
    'OFICIAL MAYOR LP 11500 ZURITA LIONEL NICOLAS\nTec. Superior en Criminalística con especialidad en Accidentología Vial'
  );
  assert.equal(sandbox.__firma.split('\n').length, 2);
  const exportSource = fs.readFileSync('js/export.js', 'utf8');
  assert.ok(exportSource.includes('${firmaProfesional}'));
});

test('los menús de navegación no quedan recortados por el scroll horizontal en tablet y móvil', () => {
  const styles = fs.readFileSync('css/workspace-redesign.css', 'utf8');
  assert.match(styles, /@media \(max-width: 1239px\)[\s\S]*?\.tabs \.management-menu \.mobile-tools-menu-items,[\s\S]*?\.tabs \.independent-modules-menu \.mobile-tools-menu-items[\s\S]*?position: static/);
  assert.match(styles, /min-width: 0/);
  assert.match(styles, /max-width: none/);
});

test('el motor PDF se carga bajo demanda y no retrasa el inicio de la aplicación', () => {
  const auth = fs.readFileSync('js/auth-gate.js', 'utf8');
  const archive = fs.readFileSync('js/archivo-fotografico.js', 'utf8');
  assert.doesNotMatch(auth, /html2pdf\.js/);
  assert.doesNotMatch(auth, /AUTOPERITIA_PDF_ERROR/);
  assert.match(archive, /async function asegurarMotorPDF\(\)/);
  assert.match(archive, /cdn\.jsdelivr\.net\/npm\/html2pdf\.js/);
  assert.match(archive, /unpkg\.com\/html2pdf\.js/);
  assert.match(archive, /await asegurarMotorPDF\(\)/);
});


test('IndexedDB reserva un almacén aislado para preparar importaciones progresivas', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  assert.match(source, /indexedDB\.open\(nombreDBAutoPeritIA, 5\)/,
    'La ampliación de esquema debe avanzar de forma explícita a la versión 5.');
  assert.match(source, /createObjectStore\("importacionTemporal", \{ keyPath: "clave" \}\)/,
    'La preparación temporal debe usar un almacén separado de los informes definitivos.');
  assert.match(source, /createIndex\("sesion", "sesion", \{ unique: false \}\)/);
  assert.match(source, /createIndex\("sesionOrden", \["sesion", "orden"\], \{ unique: true \}\)/);
  const inicio = source.indexOf('if (!db.objectStoreNames.contains("importacionTemporal"))');
  const fin = source.indexOf('\n  }\n};', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo aislar la creación del almacén temporal.');
  const migracion = source.slice(inicio, fin);
  assert.doesNotMatch(migracion, /clear\(|delete\(|cursor\.update|storeInformes\.put/,
    'La actualización del esquema no debe borrar ni reescribir pericias existentes.');
});


test('la preparación temporal guarda y limpia expedientes individualmente', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicioGuardar = source.indexOf('function guardarPaqueteImportacionTemporal(');
  const finGuardar = source.indexOf('function eliminarSesionImportacionTemporal(', inicioGuardar);
  const inicioLimpiar = finGuardar;
  const finLimpiar = source.indexOf('async function leerJSONDesdeArchivo(', inicioLimpiar);
  assert.ok(inicioGuardar >= 0 && finGuardar > inicioGuardar && finLimpiar > inicioLimpiar,
    'No se pudieron localizar las operaciones de staging.');
  const guardar = source.slice(inicioGuardar, finGuardar);
  const limpiar = source.slice(inicioLimpiar, finLimpiar);
  assert.match(guardar, /db\.transaction\(\['importacionTemporal'\], 'readwrite'\)/);
  assert.match(guardar, /registro: paquete\.registro/);
  assert.match(guardar, /adjuntos: Array\.isArray\(paquete\.adjuntos\)/);
  assert.match(guardar, /storeObject|objectStore\('importacionTemporal'\)/);
  assert.match(limpiar, /index\('sesion'\)[\s\S]*?openCursor/);
  assert.match(limpiar, /cursor\.delete\(\)/);
  assert.match(limpiar, /cursor\.continue\(\)/);
  assert.doesNotMatch(guardar + limpiar, /objectStore\('informes'\)|objectStore\('adjuntos'\)/,
    'La preparación y limpieza no deben modificar la base definitiva.');
});


test('el lector progresivo procesa arrays y respaldos envueltos sin parsear el archivo completo', async () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function procesarJSONProgresivo(file, alLeerRegistro)');
  const fin = source.indexOf('async function leerJSONDesdeArchivo(file)', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el lector progresivo.');
  const sandbox = { TextDecoder, JSON, Object, Number, Error };
  vm.runInNewContext(source.slice(inicio, fin) +
    '\nglobalThis.__procesar = procesarJSONProgresivo;', sandbox);

  const registros = [
    { id: 'uno', texto: 'comilla " y barra \\\\ y corchete ]', fotos: [{ dataUrl: 'data:image/jpeg;base64,AAAA' }] },
    { id: 'dos', detalle: { niveles: [1, { valor: 'áéí' }] } }
  ];
  const recibidos = [];
  const array = new Blob([JSON.stringify(registros)], { type: 'application/json' });
  const resultadoArray = await sandbox.__procesar(array, async registro => recibidos.push(registro));
  assert.equal(resultadoArray.cantidad, 2);
  assert.deepEqual(recibidos.map(item => item.id), ['uno', 'dos']);
  assert.equal(recibidos[0].texto, registros[0].texto);

  const envoltorio = {
    aplicacion: 'AutoPeritIA',
    tipo: 'transferencia-dispositivos',
    version: 1,
    cantidad: 2,
    informes: registros,
    eliminadas: [{ id: 'borrada', identidadRegistro: 'identidad-borrada', eliminadoEn: 10 }]
  };
  const recibidosEnvuelto = [];
  const resultadoEnvuelto = await sandbox.__procesar(
    new Blob([JSON.stringify(envoltorio)], { type: 'application/json' }),
    async registro => recibidosEnvuelto.push(registro)
  );
  assert.equal(resultadoEnvuelto.cantidad, 2);
  assert.equal(resultadoEnvuelto.metadatos.tipo, 'transferencia-dispositivos');
  assert.equal(resultadoEnvuelto.metadatos.version, 1);
  assert.equal(resultadoEnvuelto.eliminadas.length, 1);
  assert.deepEqual(recibidosEnvuelto.map(item => item.id), ['uno', 'dos']);

  await assert.rejects(() => sandbox.__procesar(
    new Blob(['[{"id":"incompleto"}'], { type: 'application/json' }),
    async () => {}
  ));
  await assert.rejects(() => sandbox.__procesar(
    new Blob(['[{"id":"uno"},]'], { type: 'application/json' }),
    async () => {}
  ));
  await assert.rejects(() => sandbox.__procesar(
    new Blob(['[] contenido-extra'], { type: 'application/json' }),
    async () => {}
  ));
  await assert.rejects(() => sandbox.__procesar(
    new Blob([JSON.stringify({ cantidad: 3, informes: registros })], { type: 'application/json' }),
    async () => {}
  ), /cantidad declarada/);
});


test('la importación desde archivo usa staging incremental y recupera cada paquete por turno', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('async function importarBackupJSON(event)');
  const fin = source.indexOf('\n}', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el importador principal.');
  const importar = source.slice(inicio, fin);
  assert.match(importar, /procesarJSONProgresivo\(file, async \(registroOriginal, orden\) =>/);
  assert.match(importar, /guardarPaqueteImportacionTemporal\(sesionImportacionTemporal, orden, paquete\)/);
  assert.match(importar, /datos\.push\(\{ \.\.\.paquete\.registro, _ordenImportacionTemporal: orden \}\)/);
  assert.match(importar, /db\.transaction\(usarStagingTemporal \? \["informes", "eliminaciones", "adjuntos", "importacionTemporal"\]/);
  assert.match(importar, /tx\.objectStore\('importacionTemporal'\)\.get\(clave\)/);
  assert.match(importar, /const procesarSiguientePaquete = indice =>/);
  assert.match(importar, /procesarSiguientePaquete\(indice \+ 1\)/);
  assert.match(importar, /await limpiarStaging\(\)/);
  assert.match(importar, /if \(!usarStagingTemporal\) \{[\s\S]*?paquetesImportacion\.set\(/,
    'El Map solo debe conservarse para la compatibilidad de datos ya parseados.');
  assert.match(importar, /event\.preparsedData === undefined/,
    'La ruta de restauración interna desde Drive debe conservar su compatibilidad.');
});


test('el cálculo de fojas mide el cuerpo A4 con las mismas dimensiones de impresión', () => {
  const source = fs.readFileSync('js/export.js', 'utf8');
  const inicio = source.indexOf('function medirPaginasInformeA4(');
  const fin = source.indexOf('function recalcularFojasTotales(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el medidor de páginas A4.');
  const medidor = source.slice(inicio, fin);
  assert.match(medidor, /width:\s*'17cm'/);
  assert.match(medidor, /boxSizing:\s*'border-box'/);
  assert.match(medidor, /display:\s*'flow-root'/);
  assert.match(medidor, /fontSize:\s*'12pt'/);
  assert.match(medidor, /lineHeight:\s*'1\.5'/);
  assert.match(medidor, /23\.7\s*\*\s*96\s*\/\s*2\.54/);
  const imprimir = source.slice(source.indexOf('function imprimirInformeSolo('));
  assert.match(imprimir, /size:\s*A4 portrait/);
  assert.match(imprimir, /margin:\s*4\.0cm 1\.0cm 2\.0cm 3\.0cm/);
  assert.match(imprimir, /font-size:\s*12pt/);
  assert.match(imprimir, /line-height:\s*1\.5/);
});

test('los menús de navegación se expanden en una fila propia en tabletas y móviles', () => {
  const styles = fs.readFileSync('css/workspace-redesign.css', 'utf8');
  const navegacion = styles.slice(styles.indexOf('/* Menús de navegación tablet/móvil:'));
  assert.match(navegacion, /\.tabs:has\(> \.management-menu\[open\]\)/);
  assert.match(navegacion, /\.tabs:has\(> \.independent-modules-menu\[open\]\)/);
  assert.match(navegacion, /flex-wrap:\s*wrap/);
  assert.match(navegacion, /overflow-x:\s*visible/);
  assert.match(navegacion, /\.tabs > \.management-menu\[open\][\s\S]*?flex:\s*1 0 100%/);
  assert.match(navegacion, /\.tabs > \.independent-modules-menu\[open\][\s\S]*?flex:\s*1 0 100%/);
  assert.match(navegacion, /mobile-tools-menu-items > \.tab-btn[\s\S]*?width:\s*100%/);
  assert.match(navegacion, /@media \(max-width:\s*1239px\)/);
});

test('biblioteca y herramientas respetan el espacio de navegación en todos los tamaños', () => {
  const styles = fs.readFileSync('css/workspace-redesign.css', 'utf8');
  const index = fs.readFileSync('index.html', 'utf8');
  assert.match(index, /id="tab-biblioteca"/);
  assert.match(styles, /#tab-biblioteca\s*\{\s*scroll-margin-top:/);
  assert.ok((styles.match(/\.tabs ~ #tab-biblioteca/g) || []).length >= 3,
    'la biblioteca debe integrarse en las reglas de escritorio, tableta y móvil');
  assert.match(styles, /\.tabs ~ #tab-herramientas, \.tabs ~ #tab-biblioteca\s*\{\s*width: 100%/);
});

test('el documento anticipa conexiones de Firebase y CDN antes de cargar recursos', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  assert.match(head, /<link rel="preconnect" href="https:\/\/www\.gstatic\.com" crossorigin>/);
  assert.match(head, /<link rel="preconnect" href="https:\/\/cdn\.jsdelivr\.net" crossorigin>/);
});

test('un cambio de cuenta durante la carga impide iniciar módulos con la identidad anterior', () => {
  const gate = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(gate, /if \(appLoading && String\(user\?\.uid \|\| ''\) !== String\(window\.AUTOPERITIA_UID \|\| ''\)\)/);
  assert.match(gate, /location\.replace\('\.\/inicio\.html'\);\s*return;\s*\}\s*validarCuenta\(user, sequence\);/);
});

test('la búsqueda de pericias agrupa pulsaciones antes de consultar IndexedDB', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const index = fs.readFileSync('index.html', 'utf8');
  assert.match(db, /function programarRenderizadoBusquedaBD\(vista = 'basedatos'\)/);
  assert.match(db, /if \(anterior\) clearTimeout\(anterior\)/);
  assert.match(db, /renderizarBD\(clave\);\s*\}, 180\)/);
  assert.match(index, /id="buscadorMisPericias"[\s\S]*?oninput="programarRenderizadoBusquedaBD\('mispericias'\)"/);
  assert.match(index, /id="buscadorDB"[\s\S]*?oninput="programarRenderizadoBusquedaBD\('basedatos'\)"/);
});


test('la base histórica permanece inactiva hasta que el operador abre su sección', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  const gate = fs.readFileSync('js/auth-gate.js', 'utf8');
  const apertura = db.slice(db.indexOf('requestDB.onsuccess ='), db.indexOf('async function actualizarEstadoAlmacenamientoLocal'));
  assert.doesNotMatch(apertura, /actualizarContadorBD\s*\(|sincronizarAhora\s*\(/,
    'Abrir IndexedDB no debe contar informes ni iniciar sincronización histórica.');
  const guardarConfig = db.slice(db.indexOf('function guardarConfigSync()'), db.indexOf('function actualizarEstadoSyncUI()'));
  assert.doesNotMatch(guardarConfig, /sincronizarAhora\s*\(/,
    'Guardar configuración no debe disparar una lectura/transferencia masiva.');
  assert.match(db, /function actualizarContadorBD\(\)\s*\{\s*const seccionBase = document\.getElementById\('tab-basedatos'\);\s*if \(!db \|\| !seccionBase \|\| seccionBase\.classList\.contains\('hidden'\)\) return;/);
  assert.match(db, /function renderizarBD\(vista = 'basedatos'\)\s*\{\s*const esMisPericias = vista === 'mispericias';\s*const seccion = document\.getElementById\(esMisPericias \? 'tab-mispericias' : 'tab-basedatos'\);\s*if \(!db \|\| !seccion \|\| seccion\.classList\.contains\('hidden'\)\) return;/);
  assert.match(core, /if \(tab === 'basedatos'\) \{\s*actualizarContadorBD\(\);\s*renderizarBD\('basedatos'\);\s*\}/);
  assert.match(core, /if \(tab === 'mispericias'\) renderizarBD\('mispericias'\);/);
  assert.match(gate, /db\.js\?v=20261231-apx-transfer-v4/);
});

test('Drive difiere la sincronización automática mientras el operador redacta o procesa recursos', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  const core = fs.readFileSync('js/core.js', 'utf8');
  const gate = fs.readFileSync('js/auth-gate.js', 'utf8');
  assert.match(drive, /function puedeEjecutarSyncDriveEnSegundoPlano\(\)/);
  assert.match(drive, /const seccionesDeTrabajo = \[\s*'tab-editor', 'tab-anexo', 'tab-elevacion', 'tab-plantillas',\s*'tab-herramientas', 'tab-biblioteca', 'tab-croquis'/);
  assert.match(drive, /return !operadorTrabajando && !laboratorioIA\?\.open && !procesandoFotos;/);
  assert.match(drive, /if \(!puedeEjecutarSyncDriveEnSegundoPlano\(\) \|\| !token \|\| Date\.now\(\) >= tokenExpira - 60000\) return;/);
  assert.match(drive, /if \(puedeEjecutarSyncDriveEnSegundoPlano\(\) && !respaldoEnCurso\) sincronizarConDrive\(true\);/);
  assert.match(drive, /autoperitia:workspace-tab-changed/);
  assert.match(core, /autoperitia:workspace-tab-changed/);
  assert.match(gate, /nube-drive\.js\?v=20261231-drive-lazy-attachments-v1/);
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /auth-gate\.js\?v=20261231-apx-transfer-v4/);
});


test('la sincronización de Drive no hidrata todos los adjuntos locales antes de fusionar', () => {
  const drive = fs.readFileSync('js/nube-drive.js', 'utf8');
  const inicio = drive.indexOf('async function ejecutarSincronizacionDrive(');
  const fin = drive.indexOf('async function sincronizarConDrive(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se pudo localizar el flujo principal de sincronización.');
  const sincronizacion = drive.slice(inicio, fin);
  assert.match(sincronizacion, /const registrosLocales = await obtenerRegistrosLocales\(\);/);
  assert.doesNotMatch(sincronizacion, /hidratarRegistrosDesdeAdjuntos\s*\(/,
    'La fusión solo necesita metadatos; los adjuntos se recuperan por pericia al publicar documentos.');
  const publicacion = drive.slice(drive.indexOf('async function crearRegistrosCompactosDrive('), drive.indexOf('async function publicarEstadoDispositivo('));
  assert.match(publicacion, /for \(const registroOriginal of registros\)/);
  assert.match(publicacion, /hidratarOriginalesDeRegistroDesdeAdjuntos\(db, registro\)/);
});


test('la exportación fotográfica calcula una sola huella por original y reutiliza sus bytes', () => {
  const source = fs.readFileSync('js/archivo-fotografico.js', 'utf8');
  const inicio = source.indexOf('async function blobDesdeFoto(');
  const fin = source.indexOf('function agregarTextoAjustado(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el recuperador de originales.');
  const recuperador = source.slice(inicio, fin);
  assert.doesNotMatch(recuperador, /subtle\.digest\s*\(/,
    'La recuperación no debe calcular una huella que luego se vuelve a calcular para el manifiesto.');
  assert.match(recuperador, /adjunto\.blob\.size !== Number\(adjunto\.tamano\)/);
  assert.match(recuperador, /adjunto\.blob\.type\.toLowerCase\(\)/);
  const exportacion = source.slice(source.indexOf('for (let i = 0; i < fotos.length; i++)'),
    source.indexOf("informar('Generando informe PDF…')"));
  assert.match(exportacion, /const bytes = await blob\.arrayBuffer\(\)/);
  assert.match(exportacion, /subtle\.digest\('SHA-256', bytes\)/);
  assert.match(exportacion, /adjuntoOriginal\?\.sha256[\s\S]*?sha256\.toLowerCase\(\) !== String\(adjuntoOriginal\.sha256\)/);
  assert.match(exportacion, /calcularCRC32\(new Uint8Array\(bytes\)\)/,
    'SHA-256 y CRC32 deben reutilizar el mismo bloque de bytes.');
});

test('el índice fotográfico limita la escala de captura para reducir memoria sin alterar los originales', () => {
  const source = fs.readFileSync('js/archivo-fotografico.js', 'utf8');
  const inicio = source.indexOf('async function crearPDFIndice(');
  const fin = source.indexOf('function limpiarParaJSON(', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el generador del índice fotográfico.');
  const indice = source.slice(inicio, fin);
  assert.match(indice, /html2canvas:\s*\{\s*scale:\s*1\.5/);
  assert.match(indice, /width:166mm;height:83mm;object-fit:contain/);
  assert.match(indice, /validarPDF\(blob, 'índice fotográfico'\)/);
});

test('las descargas documentales liberan sus URLs temporales', () => {
  const source = fs.readFileSync('js/export.js', 'utf8');
  assert.match(source, /function descargarBlobTemporal\(blob, nombreArchivo\)/);
  assert.match(source, /const url = URL\.createObjectURL\(blob\)/);
  assert.match(source, /window\.setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 60000\)/);
  assert.equal((source.match(/^  descargarBlobTemporal\(blob,/gm) || []).length, 4,
    'Informe, anexo fotográfico, croquis y nota de elevación deben usar el mismo flujo de descarga.');
});

test('la transferencia móvil usa paquetes APX con binarios separados y protege la importación JSON pesada', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /function crearArchivoAPX\(entradas\)/);
  assert.match(db, /async function leerArchivoAPX\(file\)/);
  assert.match(db, /formato:'APX-1'/);
  assert.match(db, /version:2/);
  assert.match(db, /async function huellaBlobAPX\(blob\)/);
  assert.match(db, /tipo:'respaldo-pericia-individual'/);
  assert.match(db, /esPericiaIndividualAPX/);
  assert.match(db, /restauracionAPXPreparada/);
  assert.match(db, /autoperitiaPrepararRegistrosRestauracion/);
  assert.match(db, /reubicarRegistroPreparado\(paquete,registroPreparado\.id\)/);
  assert.match(db, /verificarManifiestoAdjuntos\(resultado\.sello,paquete\)/);
  assert.match(db, /LIMITE_JSON_LEGADO = 64 \* 1024 \* 1024/);
  assert.match(db, /const esArchivoAPX =/);
  assert.match(db, /file\.size > 64 \* 1024 \* 1024/);
  assert.match(db, /no tiene el área temporal necesaria para importar paquetes APX/);
  assert.match(db, /generá el nuevo archivo de transferencia \.APX/);
  assert.match(db, /function compartirBackupMovil\(\)/);
  const inicioIndividual = db.indexOf('async function exportarPericiaIndividual(id)');
  const finIndividual = db.indexOf('function crearIdSesionImportacion()', inicioIndividual);
  assert.ok(inicioIndividual >= 0 && finIndividual > inicioIndividual);
  const exportacionIndividual = db.slice(inicioIndividual, finIndividual);
  assert.match(exportacionIndividual, /if \(esDispositivoMovil \|\| !directorioBaseSeleccionado\)/);
  assert.match(exportacionIndividual, /tipo:'respaldo-pericia-individual'/);
  assert.match(exportacionIndividual, /crearArchivoAPX\(entradas\)/);
  assert.doesNotMatch(exportacionIndividual.slice(0, exportacionIndividual.indexOf('const registro = await window.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos')), /hidratarRegistroDesdeAdjuntos/);
  assert.match(db, /const ruta='adjuntos\/'\+String\(ordenAdjunto\+\+\)/);
  assert.match(db, /clavesReferenciadas/);
  assert.match(db, /const mismaInstantanea=/);
  assert.match(db, /tieneVistaReferenciada/);
  assert.match(html, /Generar paquete de transferencia \(\.APX\)/);
  assert.match(html, /accept="\.apx,\.json,\.zip/);
  assert.match(html, /Importar paquete \(\.APX\)/);
});

test('el contenedor APX escribe y vuelve a leer archivos binarios sin descomprimirlos en memoria', async () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const inicio = db.indexOf('const APX_MIME =');
  const fin = db.indexOf('function leerRegistroExportacion', inicio);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontraron las rutinas APX aislables.');
  const sandbox = {
    Blob, TextEncoder, TextDecoder, Uint8Array, Uint32Array, DataView,
    Map, Date, Math, Number, String, Array, Promise
  };
  vm.runInNewContext(
    db.slice(inicio, fin) + '\nglobalThis.__apx = { crearArchivoAPX, leerArchivoAPX };',
    sandbox
  );
  const manifest = JSON.stringify({ aplicacion: 'AutoPeritIA', tipo: 'transferencia-dispositivos', version: 2, formato: 'APX-1' });
  const bytes = new Uint8Array([0, 1, 2, 3, 127, 128, 254, 255]);
  const archivo = await sandbox.__apx.crearArchivoAPX([
    { nombre: 'manifest.json', blob: new Blob([manifest], { type: 'application/json' }) },
    { nombre: 'adjuntos/00000000.bin', blob: new Blob([bytes], { type: 'image/jpeg' }) }
  ]);
  assert.equal(archivo.type, 'application/vnd.autoperitia.transfer');
  const leido = await sandbox.__apx.leerArchivoAPX(archivo);
  assert.equal(await leido.entradas.get('manifest.json').text(), manifest);
  assert.deepEqual(
    Array.from(new Uint8Array(await leido.entradas.get('adjuntos/00000000.bin').arrayBuffer())),
    Array.from(bytes)
  );
});

test('el listado de pericias recorre IndexedDB por cursor y no retiene fotografías Base64', () => {
  const source = fs.readFileSync('js/db.js', 'utf8');
  const inicio = source.indexOf('function renderizarBD(vista =');
  const fin = source.indexOf('\\nfunction ', inicio + 1);
  assert.ok(inicio >= 0 && fin > inicio, 'No se encontró el renderizador de listados.');
  const renderizador = source.slice(inicio, fin);
  assert.match(renderizador, /objectStore\\(["']informes["']\\)\\.openCursor\\(\\)/);
  assert.doesNotMatch(renderizador, /objectStore\\(["']informes["']\\)\\.getAll\\(/);
  assert.match(renderizador, /_cantidadFotos:\\s*Array\\.isArray\\(origen\\.fotos\\)\\s*\\?\\s*origen\\.fotos\\.length/);
  assert.doesNotMatch(renderizador, /dataUrlOriginal|blobOriginal|foto\\.dataUrl/);
});
