// ==========================================
// 3. FOJAS, ANEXOS, NOTA DE ELEVACIÓN Y DOC/PDF
// ==========================================
// Descarga y libera la URL temporal después de que el navegador haya iniciado la descarga.
function descargarBlobTemporal(blob, nombreArchivo) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nombreArchivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function calcularPaginacionFotos() {
  const modo = document.getElementById('fotosPorPagina')?.value || '6';
  const cols = Math.max(2, Math.min(3, parseInt(document.getElementById('columnasFoto')?.value || '2', 10)));
  const campoAlto = document.getElementById('altoFotoMM');
  let altoSolicitado = parseInt(campoAlto?.value || '50', 10);
  if (!Number.isFinite(altoSolicitado)) altoSolicitado = 50;

  // Automático: tres filas de fotografías con epígrafe compacto.
  const porPagina = modo === 'auto'
    ? cols * 3
    : Math.max(cols, Math.min(8, parseInt(modo, 10) || 6));

  const filas = Math.ceil(porPagina / cols);
  const espacioVerticalMM = 205;
  const altoMaximo = Math.max(30, Math.floor(espacioVerticalMM / filas - 14));
  const altoMM = Math.max(30, Math.min(105, altoSolicitado, altoMaximo));
  if (campoAlto) campoAlto.value = String(altoMM);

  const totalPagsAnexo = fotosAnexo.length ? Math.ceil(fotosAnexo.length / porPagina) : 0;
  const info = document.getElementById('paginasAnexoInfo');
  if (info) info.value = `${totalPagsAnexo} hoja(s) (${porPagina} fotos/hoja)`;
  return { porPagina, cols, altoMM, totalPagsAnexo };
}

function recalcularLayoutFotos() {
  calcularPaginacionFotos();
  recalcularFojasTotales();
}

function obtenerTextoInformeParaExportar() {
  if (typeof obtenerTextoInformePlano === 'function') return obtenerTextoInformePlano();
  return document.getElementById('resultadoInforme')?.innerText || '';
}

function calcularFojasUtiles(paginasInforme, paginasAnexos) {
  const carasInforme = Math.max(1, Math.ceil(Number(paginasInforme) || 1));
  const hojasAnexos = Math.max(0, Math.floor(Number(paginasAnexos) || 0));

  // En el informe, anverso y vuelta pertenecen a una misma foja.
  // Cada página de un anexo comienza una hoja nueva y suma una foja correlativa.
  return Math.max(1, Math.ceil(carasInforme / 2) + hojasAnexos);
}

function medirPaginasInformeA4(texto) {
  if (!texto || texto.startsWith('Completá los datos')) return 1;
  if (!document.body || typeof document.createElement !== 'function') return 1;

  // Reproduce el ancho útil y la altura imprimible de imprimirInformeSolo():
  // A4, márgenes 4 cm superior, 1 cm derecho, 2 cm inferior y 3 cm izquierdo.
  const zona = document.createElement('div');
  Object.assign(zona.style, {
    position: 'absolute',
    left: '-100000px',
    top: '0',
    width: '17cm',
    boxSizing: 'border-box',
    display: 'flow-root',
    margin: '0',
    padding: '0',
    border: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    fontFamily: '"Times New Roman", Times, serif',
    fontSize: '12pt',
    lineHeight: '1.5',
    color: '#000'
  });
  zona.innerHTML = construirHTMLCuerpoInforme(texto);
  document.body.appendChild(zona);

  let altoContenido = 0;
  try {
    altoContenido = Math.max(zona.scrollHeight || 0, zona.getBoundingClientRect?.().height || 0);
  } finally {
    zona.remove();
  }

  // 1 cm = 96/2.54 CSS px. El margen imprimible vertical deja 23,7 cm.
  const altoUtilA4 = 23.7 * 96 / 2.54;
  if (!Number.isFinite(altoContenido) || altoContenido <= 0) return 1;
  return Math.max(1, Math.ceil((altoContenido - 1) / altoUtilA4));
}

function recalcularFojasTotales() {
  const texto = obtenerTextoInformeParaExportar();

  // Solo se computan los anexos seleccionados para la elevación e impresión conjunta.
  // El informe se mide con su maquetación HTML A4, no contando caracteres o líneas estimadas.
  const paginasInforme = medirPaginasInformeA4(texto);
  const { totalPagsAnexo } = calcularPaginacionFotos();
  const opciones = obtenerSeleccionDocumentalElevacion();
  const paginasFotosSeleccionadas = opciones.fotos ? totalPagsAnexo : 0;
  const hayCroquis = Boolean(croquisFijadoDataUrl || (Array.isArray(elementosCroquis) && elementosCroquis.length > 0));
  const paginasCroquisSeleccionadas = opciones.croquis && hayCroquis ? 1 : 0;

  const totalFojasUtiles = calcularFojasUtiles(
    paginasInforme,
    paginasFotosSeleccionadas + paginasCroquisSeleccionadas
  );

  const campoFojas = document.getElementById('cantFojas');
  if (campoFojas) campoFojas.value = String(totalFojasUtiles);
  actualizarNotaElevacion();
}
function numeroALetrasFojas(n) {
  const map = {1:"UNA (01)", 2:"DOS (02)", 3:"TRES (03)", 4:"CUATRO (04)", 5:"CINCO (05)", 6:"SEIS (06)", 7:"SIETE (07)", 8:"OCHO (08)", 9:"NUEVE (09)", 10:"DIEZ (10)", 11:"ONCE (11)", 12:"DOCE (12)"};
  return map[n] || `${n} (${n < 10 ? '0'+n : n})`;
}

function actualizarNotaElevacion() {
  actualizarDisponibilidadOpcionesElevacion();

  const num = document.getElementById('numInforme').value || '[XXXX]';
  const sum = document.getElementById('sumario').value || '[XXXXXX]';
  const cv = document.getElementById('comisaria').value || '[XX]';
  const fisc = obtenerOrganismoInterviniente();
  const carat = document.getElementById('caratula').value || 'LESIONES CULPOSAS';
  const fojas = parseInt(document.getElementById('cantFojas').value || '2', 10);
  const resumenLineas = (document.getElementById('elevacionResumenVehiculos').value || '').trim();

  const dia = document.getElementById('elevDia').value.trim() || '____';
  const mes = document.getElementById('elevMes').value.trim() || '____________';
  const anio = document.getElementById('elevAnio').value.trim() || '2026';

  const seleccion = obtenerSeleccionDocumentalElevacion();
  const documentacion = ['[✓] Informe Técnico'];
  if (seleccion.fotos) documentacion.push('[✓] Anexo I — Registro fotográfico (' + fotosAnexo.length + ' fotografías)');
  if (seleccion.croquis) documentacion.push('[✓] Anexo II — Croquis ilustrativo');
  if (seleccion.otros) {
    const detalleOtros = document.getElementById('elevacionOtrosDetalle')?.value.trim();
    documentacion.push('[✓] ' + (detalleOtros || 'Otra documentación complementaria (se adjunta por separado)'));
  }

  const firmaProfesional = typeof obtenerFirmaProfesionalActual === 'function'
    ? obtenerFirmaProfesionalActual()
    : '';
  const identificacionProfesional = firmaProfesional
    ? firmaProfesional.split('\n')[0]
    : 'personal técnico actuante';

  const destinatario = document.getElementById('fiscalia')?.value === 'LIBRE' ? fisc : 'Fiscalía Flagrancia ' + document.getElementById('fiscalia').value;
  const nota = `Sección Investigación Científica Vial
Informe Técnico Nº ${num}/2026

Ciudad Autónoma de Buenos Aires, ${dia} de ${mes} de ${anio}.

A la ${destinatario}
S................/................D.

Tengo el agrado de dirigirme a Ud., en relación al Sumario N° ${sum}/2026, instruidas por la CV ${cv}, caratulado ${carat}, con el fin de remitir el trabajo realizado por ${identificacionProfesional}, numerario de esta Sección Investigación Científica Vial,

${resumenLineas}

Documentación que se eleva:
${documentacion.join('\n')}

En tal sentido se adjunta un Informe Técnico, el cual consta de ${numeroALetrasFojas(fojas)} fojas útiles. Sin otro particular, saludo a Ud. muy atte.-\n\n${firmaProfesional}`;

  document.getElementById('vistaNotaElevacion').innerText = nota;
}
function cargarFotos(event, sectorTomaForzado = null) {
  const files = Array.from(event.target.files || []).filter(file =>
    file instanceof Blob && /^image\//i.test(file.type || '')
  );

  // Permite volver a seleccionar la misma imagen en el siguiente intento.
  try { if (event.target && 'value' in event.target) event.target.value = ''; } catch (_) {}
  const sectorToma = sectorTomaForzado === null
    ? obtenerSectorTomaFotografica()
    : String(sectorTomaForzado || '').trim();
  const vehiculoId = obtenerVehiculoActivoParaProximasTomas();

  if (!files.length) {
    const estado = document.getElementById('estadoCapturaCamara');
    if (estado) estado.textContent = 'No se recibió una fotografía válida.';
    return colaCargaFotos;
  }

  fotosPendientesProcesamiento += files.length;
  actualizarEstadoColaFotos();

  // Una sola imagen decodificada y un solo canvas a la vez: evita picos de RAM.
  files.forEach(file => {
    colaCargaFotos = colaCargaFotos.catch(() => {}).then(async () => {
      let bitmap = null;
      let objectUrl = null;
      let canvas = null;
      try {
        if (typeof createImageBitmap === 'function') {
          bitmap = await createImageBitmap(file);
        } else {
          objectUrl = URL.createObjectURL(file);
          const img = new Image();
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error('No se pudo decodificar la fotografía.'));
            img.src = objectUrl;
          });
          bitmap = img;
        }

        const maxW = 720;
        const maxH = 900;
        const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error('No se pudo preparar la copia optimizada.');
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

        const vistaBlob = await new Promise((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo comprimir la fotografía.')), 'image/jpeg', 0.80);
        });
        // Solo la copia reducida pasa a Data URL; el original permanece como Blob/File intacto.
        const dataUrl = await convertirBlobFotoADataURL(vistaBlob);

        fotosAnexo.push({
          id: Date.now() + Math.random(),
          dataUrl,
          blobOriginal: file,
          sectorToma,
          vehiculoId,
          epigrafe: construirEpigrafeFoto(sectorToma)
        });
        recalcularFojasTotales();
        renderizarGaleria();
        const estado = document.getElementById('estadoCapturaCamara');
        if (estado) estado.textContent = 'Fotografía incorporada. El original se conserva sin modificar para el guardado local de la pericia.';
      } catch (error) {
        console.error('No se pudo incorporar una fotografía:', error);
        const estado = document.getElementById('estadoCapturaCamara');
        if (estado) estado.textContent = 'No se pudo procesar una fotografía. El archivo de origen no fue modificado; intentá incorporarlo nuevamente.';
      } finally {
        if (bitmap && typeof bitmap.close === 'function') bitmap.close();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        if (canvas) { canvas.width = 1; canvas.height = 1; }
        fotosPendientesProcesamiento = Math.max(0, fotosPendientesProcesamiento - 1);
        actualizarEstadoColaFotos();
        if (!fotosPendientesProcesamiento) window.programarAutoguardadoPeritIA?.(1200);
      }
    });
  });
  return colaCargaFotos;
}

// Captura mediante la aplicación de cámara nativa del teléfono.
// El navegador recibe cada fotografía al regresar de la cámara y la incorpora sin confirmación.
function obtenerVehiculoActivoParaProximasTomas() {
  const selector = document.getElementById('vehiculoActivoFotografico');
  const vehiculoId = String(selector?.value || '');
  return vehiculosList.some(vehiculo => String(vehiculo.vehiculoId || '') === vehiculoId)
    ? vehiculoId
    : '';
}

function actualizarSelectorVehiculoToma() {
  const selector = document.getElementById('vehiculoActivoFotografico');
  if (!selector) return;

  const seleccionAnterior = String(selector.value || '');
  const opciones = [
    '<option value="">Sin vehículo asociado</option>',
    ...vehiculosList.map((vehiculo, indice) => {
      const id = String(vehiculo.vehiculoId || '');
      return '<option value="' + escapeAttr(id) + '">' +
        escapeHTML(construirEtiquetaVehiculoFoto(vehiculo, indice)) +
        '</option>';
    })
  ];

  selector.innerHTML = opciones.join('');
  selector.value = vehiculosList.some(vehiculo =>
    String(vehiculo.vehiculoId || '') === seleccionAnterior
  ) ? seleccionAnterior : '';
}

function obtenerSectorTomaFotografica() {
  const selector = document.getElementById('sectorTomaFotografica');
  if (!selector) return '';

  if (selector.value === '__otro__') {
    return document.getElementById('detalleSectorToma')?.value.trim() || 'Otro';
  }
  return selector.value.trim();
}

function construirEpigrafeFoto(sectorToma = '') {
  const epigrafeBase = 'Vista ilustrativa del relevamiento pericial.';
  return sectorToma
    ? epigrafeBase + ' Punto de toma: ' + sectorToma + '.'
    : epigrafeBase;
}

let colaProcesamientoFotos = Promise.resolve();
let colaCargaFotos = Promise.resolve();
let fotosPendientesProcesamiento = 0;
let secuenciaCapturaFotos = 0;

function convertirBlobFotoADataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer la fotografía procesada.'));
    reader.readAsDataURL(blob);
  });
}

function actualizarEstadoColaFotos() {
  const estado = document.getElementById('estadoCapturaCamara');
  if (estado) {
    estado.textContent = fotosPendientesProcesamiento > 0
      ? `${fotosPendientesProcesamiento} foto(s) en procesamiento; ${fotosAnexo.length} lista(s) en el Anexo I. Podés continuar con la siguiente toma desde la cámara del teléfono.`
      : `${fotosAnexo.length} fotografía(s) incorporadas. Tocá “Cámara del teléfono” para realizar otra toma.`;
  }
  const resumenFotos = document.getElementById('estadoFotosTrabajo');
  const puntoFotos = document.getElementById('estadoFotosDot');
  if (resumenFotos) {
    resumenFotos.textContent = fotosPendientesProcesamiento > 0
      ? `Procesando ${fotosPendientesProcesamiento} · ${fotosAnexo.length} listas`
      : `${fotosAnexo.length} listas · sin pendientes`;
  }
  if (puntoFotos) {
    puntoFotos.className = 'estado-trabajo-dot ' +
      (fotosPendientesProcesamiento > 0 ? 'is-warn' : 'is-ok');
  }

  const accionesDependientesDeFotos = /guardarEnBD|descargarWordSoloAnexo|imprimirPDFCompleto|imprimirAnexoFotosSolo/;
  document.querySelectorAll('button[onclick]').forEach(boton => {
    if (!accionesDependientesDeFotos.test(boton.getAttribute('onclick') || '')) return;

    if (fotosPendientesProcesamiento > 0) {
      if (boton.dataset.bloqueadoPorColaFotos !== 'true') {
        boton.dataset.disabledAntesDeColaFotos = String(boton.disabled);
        boton.dataset.bloqueadoPorColaFotos = 'true';
      }
      boton.disabled = true;
      boton.title = 'Esperá a que termine el procesamiento de las fotografías.';
    } else if (boton.dataset.bloqueadoPorColaFotos === 'true') {
      boton.disabled = boton.dataset.disabledAntesDeColaFotos === 'true';
      delete boton.dataset.disabledAntesDeColaFotos;
      delete boton.dataset.bloqueadoPorColaFotos;
      boton.removeAttribute('title');
    }
  });
}

function encolarProcesamientoFoto(
  canvas,
  sectorToma = obtenerSectorTomaFotografica(),
  vehiculoId = obtenerVehiculoActivoParaProximasTomas()
) {
  const numeroCaptura = ++secuenciaCapturaFotos;
  fotosPendientesProcesamiento += 1;
  actualizarEstadoColaFotos();

  const blobOriginalPendiente = new Promise(resolve => {
    if (typeof canvas.toBlob !== 'function') {
      resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.95) });
      return;
    }
    canvas.toBlob(blob => resolve({ blob }), 'image/jpeg', 0.95);
  });
  const canvasVista = document.createElement('canvas');
  const escalaVista = canvas.width > 720 ? 720 / canvas.width : 1;
  canvasVista.width = Math.max(1, Math.round(canvas.width * escalaVista));
  canvasVista.height = Math.max(1, Math.round(canvas.height * escalaVista));
  canvasVista.getContext('2d').drawImage(canvas, 0, 0, canvasVista.width, canvasVista.height);
  const blobVistaPendiente = new Promise(resolve => {
    if (typeof canvasVista.toBlob !== 'function') {
      resolve({ dataUrl: canvasVista.toDataURL('image/jpeg', 0.82) });
      return;
    }
    canvasVista.toBlob(blob => resolve({ blob }), 'image/jpeg', 0.82);
  });

  colaProcesamientoFotos = colaProcesamientoFotos.then(async () => {
    try {
      const [resultadoOriginal, resultadoVista] = await Promise.all([
        blobOriginalPendiente, blobVistaPendiente
      ]);
      const blobOriginal = resultadoOriginal.blob || (resultadoOriginal.dataUrl
        ? await (await fetch(resultadoOriginal.dataUrl)).blob()
        : null);
      const dataUrl = resultadoVista.dataUrl || (resultadoVista.blob
        ? await convertirBlobFotoADataURL(resultadoVista.blob)
        : null);

      if (!dataUrl || !(blobOriginal instanceof Blob) || !blobOriginal.size) {
        throw new Error('El navegador no pudo conservar la fotografía original y su vista optimizada.');
      }

      fotosAnexo.push({
        id: Date.now() + Math.random(),
        dataUrl,
        blobOriginal,
        sectorToma,
        vehiculoId,
        epigrafe: construirEpigrafeFoto(sectorToma)
      });

      recalcularFojasTotales();
      renderizarGaleria();
    } catch (error) {
      console.error('No se pudo procesar la captura fotográfica ' + numeroCaptura + ':', error);
      const estado = document.getElementById('estadoCapturaCamara');
      if (estado) estado.textContent = `No se pudo incorporar la toma ${numeroCaptura}. Volvé a tocar “Cámara del teléfono” para repetirla.`;
    } finally {
      fotosPendientesProcesamiento = Math.max(0, fotosPendientesProcesamiento - 1);
      actualizarEstadoColaFotos();
      if (!fotosPendientesProcesamiento) window.programarAutoguardadoPeritIA?.(1200);
    }
  });

  return colaProcesamientoFotos;
}

function inicializarCamaraFotografica() {
  const tab = document.getElementById('tab-anexo');
  const encabezado = tab?.querySelector('h2');
  if (!tab || !encabezado || document.getElementById('panelCamaraFotografica')) return;

  const panel = document.createElement('section');
  panel.id = 'panelCamaraFotografica';
  panel.className = 'panel-captura-campo';
  panel.innerHTML = `
    <div class="captura-campo-titulo">
      <div><strong>Registro fotográfico de campo</strong><small>Se utiliza la cámara nativa del teléfono. Cada foto se incorpora automáticamente al regresar.</small></div>
      <span class="captura-local-chip">● Original local</span>
    </div>
    <div class="captura-campo-controles">
      <label for="sectorTomaFotografica">Punto / sector de toma</label>
      <select id="sectorTomaFotografica">
        <option value="Lugar del relevamiento" selected>Lugar del relevamiento</option>
        <option value="Frente">Frente</option><option value="Posterior">Posterior</option>
        <option value="Lateral derecho">Lateral derecho</option><option value="Lateral izquierdo">Lateral izquierdo</option>
        <option value="Panorámica">Panorámica</option><option value="Vista general">Vista general</option>
        <option value="Calzada">Calzada</option><option value="Vereda">Vereda</option>
        <option value="Intersección">Intersección</option><option value="Zona de impacto">Zona de impacto</option>
        <option value="Posición final">Posición final</option><option value="Entorno / perímetro">Entorno / perímetro</option>
        <option value="Sector del vehículo">Sector del vehículo</option><option value="Varios">Varios</option>
        <option value="__otro__">Otro (especificar)</option>
      </select>
      <input type="text" id="detalleSectorToma" placeholder="Especificar punto o sector" hidden>
      <label for="vehiculoActivoFotografico">Vehículo asociado</label>
      <select id="vehiculoActivoFotografico"><option value="">Sin vehículo asociado</option></select>
    </div>
    <div class="captura-campo-acciones">
      <button type="button" id="btnCamaraNativa" class="btn-captura-nativa">📷 Cámara del teléfono</button>
      <button type="button" id="btnElegirFotos" class="btn-elegir-fotos">▣ Elegir fotos existentes</button>
      <input type="file" id="inputCamaraNativa" accept="image/*" capture="environment" hidden>
      <p id="estadoCapturaCamara" role="status" aria-live="polite">Tomá una fotografía con la cámara del teléfono. Al regresar, se agregará automáticamente; volvé a tocar el botón para la toma siguiente.</p>
    </div>
  `;

  encabezado.insertAdjacentElement('afterend', panel);
  if (typeof asegurarIdentificadoresVehiculos === 'function') asegurarIdentificadoresVehiculos();
  actualizarSelectorVehiculoToma();

  const selectorSector = document.getElementById('sectorTomaFotografica');
  const detalleSector = document.getElementById('detalleSectorToma');
  const actualizarSector = () => {
    const otro = selectorSector.value === '__otro__';
    detalleSector.hidden = !otro;
    detalleSector.style.display = otro ? 'block' : 'none';
  };
  selectorSector.addEventListener('change', actualizarSector);
  actualizarSector();

  document.getElementById('btnCamaraNativa').addEventListener('click', () => {
    document.getElementById('inputCamaraNativa')?.click();
  });
  document.getElementById('btnElegirFotos').addEventListener('click', () => {
    document.getElementById('inputFotos')?.click();
  });
  document.getElementById('inputCamaraNativa').addEventListener('change', event => {
    if (event.target.files?.length) cargarFotos(event);
    event.target.value = '';
  });
}

function construirEtiquetaVehiculoFoto(vehiculo, indice) {
  const descripcion = [vehiculo.tipo, vehiculo.marcaModelo].filter(Boolean).join(' ');
  const dominio = vehiculo.dominio ? ' · Dominio ' + vehiculo.dominio : '';
  return 'VEHÍCULO ' + (indice + 1) + (descripcion ? ' — ' + descripcion : '') + dominio;
}

function actualizarEtiquetasVehiculosEnGaleria() {
  document.querySelectorAll('#galeriaFotos select[data-vehiculo-asociado="true"]').forEach(selector => {
    Array.from(selector.options).forEach(opcion => {
      const id = opcion.getAttribute('data-vehiculo-id');
      if (!id) return;
      const indice = vehiculosList.findIndex(vehiculo => String(vehiculo.vehiculoId) === id);
      if (indice >= 0) opcion.textContent = construirEtiquetaVehiculoFoto(vehiculosList[indice], indice);
    });
  });
}

function obtenerEtiquetaVehiculoAsociado(foto) {
  const indice = vehiculosList.findIndex(vehiculo =>
    String(vehiculo.vehiculoId || '') === String(foto.vehiculoId || '')
  );
  return indice >= 0 ? construirEtiquetaVehiculoFoto(vehiculosList[indice], indice) : '';
}

// Conserva los nodos de las fotografías ya renderizadas. Así, incorporar una toma
// no destruye los controles, el foco ni el estado visual de las fotografías anteriores.
const nodosGaleriaFotos = new Map();

function crearNodoFotoGaleria() {
  const div = document.createElement('div');
  div.className = 'photo-item';
  div.innerHTML = `
    <div class="photo-item-cabecera" style="display:flex;justify-content:space-between;align-items:center;">
      <strong class="photo-item-numero" style="font-size:0.85rem;color:var(--accent);"></strong>
      <button type="button" class="btn-danger photo-item-eliminar" aria-label="Eliminar fotografía">✕</button>
    </div>
    <img class="photo-item-imagen" loading="lazy" decoding="async" alt="Fotografía del relevamiento">
    <label class="photo-item-label-sector" style="display:block;margin:7px 0 4px;font-size:0.8rem;font-weight:700;">Vista / sector de toma</label>
    <select class="photo-item-sector" style="width:100%;margin-bottom:7px;padding:8px;"></select>
    <label class="photo-item-label-vehiculo" style="display:block;margin:7px 0 4px;font-size:0.8rem;font-weight:700;">Vehículo asociado</label>
    <select class="photo-item-vehiculo" data-vehiculo-asociado="true" style="width:100%;margin-bottom:7px;padding:8px;"></select>
    <input class="photo-item-epigrafe" type="text">
  `;
  return div;
}

function actualizarOpcionesSelectFoto(select, opciones, valor) {
  const firma = opciones.map(opcion => opcion.value + '\\u0000' + opcion.label).join('\\u0001');
  if (select.dataset.firmaOpciones !== firma) {
    select.replaceChildren(...opciones.map(opcion => {
      const elemento = document.createElement('option');
      elemento.value = opcion.value;
      elemento.textContent = opcion.label;
      if (opcion.vehiculoId) elemento.dataset.vehiculoId = opcion.vehiculoId;
      return elemento;
    }));
    select.dataset.firmaOpciones = firma;
  }
  if (select.value !== valor) select.value = valor;
}

function renderizarGaleria() {
  const contador = document.getElementById('fotoCount');
  const galeria = document.getElementById('galeriaFotos');
  if (contador) contador.textContent = fotosAnexo.length;
  if (!galeria) return;

  const sectoresDisponibles = [
    'Lugar del relevamiento', 'Frente', 'Posterior', 'Lateral derecho',
    'Lateral izquierdo', 'Panorámica', 'Vista general', 'Varios',
    'Calzada', 'Vereda', 'Intersección', 'Zona de impacto',
    'Posición final', 'Entorno / perímetro', 'Sector del vehículo'
  ];
  const idsPresentes = new Set();
  let nodoAnterior = null;

  fotosAnexo.forEach((foto, idx) => {
    const id = String(foto.id ?? ('foto-' + idx));
    idsPresentes.add(id);
    let div = nodosGaleriaFotos.get(id);
    if (!div) {
      div = crearNodoFotoGaleria();
      div.dataset.fotoId = id;
      nodosGaleriaFotos.set(id, div);
    }

    const numero = div.querySelector('.photo-item-numero');
    const eliminar = div.querySelector('.photo-item-eliminar');
    const imagen = div.querySelector('.photo-item-imagen');
    const labelSector = div.querySelector('.photo-item-label-sector');
    const selectorSector = div.querySelector('.photo-item-sector');
    const labelVehiculo = div.querySelector('.photo-item-label-vehiculo');
    const selectorVehiculo = div.querySelector('.photo-item-vehiculo');
    const epigrafe = div.querySelector('.photo-item-epigrafe');

    numero.textContent = 'PLACA N° ' + (idx + 1);
    eliminar.setAttribute('aria-label', 'Eliminar fotografía ' + (idx + 1));
    eliminar.onclick = () => eliminarFoto(idx);
    if (imagen.dataset.fotoId !== id) {
      imagen.src = foto.dataUrl;
      imagen.dataset.fotoId = id;
    }

    const sectorActual = String(foto.sectorToma || '');
    const sectoresFoto = sectoresDisponibles.slice();
    if (sectorActual && !sectoresFoto.includes(sectorActual)) sectoresFoto.push(sectorActual);
    actualizarOpcionesSelectFoto(
      selectorSector,
      [{value:'',label:'Sin clasificar'}, ...sectoresFoto.map(sector => ({value:sector,label:sector}))],
      sectorActual
    );
    labelSector.htmlFor = 'clasificacionFoto-' + idx;
    selectorSector.id = 'clasificacionFoto-' + idx;
    selectorSector.onchange = () => actualizarSectorTomaFoto(idx, selectorSector.value);

    const vehiculoActualId = String(foto.vehiculoId || '');
    const opcionesVehiculo = [{value:'',label:'Sin vehículo asociado'}];
    vehiculosList.forEach((vehiculo, indiceVehiculo) => {
      const vehiculoId = String(vehiculo.vehiculoId || '');
      opcionesVehiculo.push({
        value: vehiculoId,
        label: construirEtiquetaVehiculoFoto(vehiculo, indiceVehiculo),
        vehiculoId
      });
    });
    if (vehiculoActualId && !vehiculosList.some(v => String(v.vehiculoId || '') === vehiculoActualId)) {
      opcionesVehiculo.push({value:vehiculoActualId,label:'Referencia no disponible'});
    }
    actualizarOpcionesSelectFoto(selectorVehiculo, opcionesVehiculo, vehiculoActualId);
    labelVehiculo.htmlFor = 'vehiculoFoto-' + idx;
    selectorVehiculo.id = 'vehiculoFoto-' + idx;
    selectorVehiculo.onchange = () => actualizarVehiculoAsociadoFoto(idx, selectorVehiculo.value);

    epigrafe.id = 'epigrafeFoto-' + idx;
    epigrafe.setAttribute('aria-label', 'Epígrafe de la placa ' + (idx + 1));
    if (epigrafe.value !== String(foto.epigrafe || '')) epigrafe.value = String(foto.epigrafe || '');
    epigrafe.onchange = () => actualizarEpigrafe(idx, epigrafe.value);

    // Solo se mueve un nodo cuando cambió realmente su posición.
    const siguiente = nodoAnterior ? nodoAnterior.nextElementSibling : galeria.firstElementChild;
    if (siguiente !== div) galeria.insertBefore(div, siguiente || null);
    nodoAnterior = div;
  });

  for (const [id, nodo] of nodosGaleriaFotos) {
    if (!idsPresentes.has(id)) {
      nodo.remove();
      nodosGaleriaFotos.delete(id);
    }
  }
  actualizarEstadoColaFotos();
}

function actualizarSectorTomaFoto(idx, val) {
  const foto = fotosAnexo[idx];
  if (!foto) return;

  const epigrafeAutomaticoAnterior = construirEpigrafeFoto(foto.sectorToma || '');
  const epigrafeSinEdicionManual = !foto.epigrafe || foto.epigrafe === epigrafeAutomaticoAnterior;

  foto.sectorToma = String(val || '').trim();
  // Actualiza el texto generado automáticamente, pero nunca pisa un epígrafe editado.
  if (epigrafeSinEdicionManual) {
    foto.epigrafe = construirEpigrafeFoto(foto.sectorToma);
  }
  renderizarGaleria();
}

function actualizarVehiculoAsociadoFoto(idx, vehiculoId) {
  if (!fotosAnexo[idx]) return;
  fotosAnexo[idx].vehiculoId = String(vehiculoId || '');
}

function actualizarEpigrafe(idx, val) {
  if (fotosAnexo[idx]) fotosAnexo[idx].epigrafe = val;
}
function eliminarFoto(idx) {
  fotosAnexo.splice(idx, 1);
  recalcularFojasTotales();
  renderizarGaleria();
}

function escapeHTML(str) {
  return String(str || '').replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const EMBLEMA_POLICIA_CIENTIFICA_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAQDAwMDAgQDAwMEBAQFBgoGBgUFBgwICQcKDgwPDg4MDQ0PERYTDxAVEQ0NExoTFRcYGRkZDxIbHRsYHRYYGRj/2wBDAQQEBAYFBgsGBgsYEA0QGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBj/wgARCACgAKADASIAAhEBAxEB/8QAHAAAAQUBAQEAAAAAAAAAAAAABgADBAUHAgEI/8QAGQEAAgMBAAAAAAAAAAAAAAAAAwQAAQIF/9oADAMBAAIQAxAAAAH5/SUiSUiXpUUApZaTMe5wFMNOqsIh6JzJktdtVdJk6JxhLo+JIRkkpEkpFL91JznxbeOSkHV2lPCSfsGont1JtaBSElNHekYqS2rcQx+PreWjNGSSb665MDLk11DbaTvqbxtRzrn0d1RHU+XtyltMx06647p7jOurCskZtyisXW0ca8KBdR/3Xs60x7msONPIdNukvgIg64vhF67EkOK8ouuthyz6sustx3cna1m9xnWjHW94cbGVnJtoyl/mX5gNkVX4554j0UJ3ufEzoNMyPANqeZ+7DrOb6FlP0ZdMGNuD438tanmp2cFi2uh76BjcUe50ghEi+RecuI9EfGruCXGzzYbQS1+T7rj+q0EalcyoDbLedR5FVLKIo66aHvsULQZ7nV2mY1r10nWu0OkoUyWTBDY8srsOgZxnms+GIFqFSqEjrBJo1uG+zruNd8D3IyrSMmf5vhgH9JdDYr4TvGU4LZFSKuy/IEYmL/KS5ytVMidxIFnXci88OyJot+Vfla6gLC/vifQSSEaXqeQy3efsskat9idie2yXQp1Pi3TSvayRqT13VvV8epd50zLfI4jpJKPpJSJJSelIqig1uZjNi9ztX4A5dWfQQ+HIf1+bwJRMMrxLpJJCMklJ/8QALBAAAgIBAwIFBAIDAQAAAAAAAwQBAgUABhESExQVITEyECAiMwcwFiM1NP/aAAgBAQABBQL7woOH1TAt21/j19Tt6+r4JyujItg/s450phDm0FJNTUm0SrAikESlSCuJ0lWBM9dqWPj0mtN4VgH9K6xWTJ44CNKwQ8qBEapxVDWzkFSuzWwm2IadXbATIL0AfQQeKfqSY07jAuVMEi5vtWWI0wssFFfme4cw0sh3bUa/CsdWu5fXcvrr1W0RoZLAcv4SFK0v23FAvrmCRc31iJm2PTqioFUrunL1kfr0TM2+nTxTzRWGfM1PGdPNNRMxqeZoQsMBYHVV/JpQ6rPv9MGp3DXtzb05j0j3m3A6MZoI9Y1SXx5sGPld7/p7CVC5kpyy/jIjrpoRJEfnmR24tmk+w3qI5lYMKY7VY5mZ5tkclKZuWn2wYBOWRSLwmQfG3l3f+nsnsY7CW2YtmlbQ7i38fkZevE9NrRxOngeLxmsUHvZUs/lr2HSOSNjlqcByPW3lqsbbVohXKqf+61Bk3Fi2sJd438h0XyGdxyu68BjS9nK2ji/uPQp0+HsZLb9OWb/PRPn19oOC6Gi9dxilXCHvicamzjRCIDK9/FCcQW2RdKux9vsq41BTbu3zki7nVBKU/Zqnzz1OnI7fj/RPvT5z8n+vyiFmuTtutx4VrQKZBVm0KbnRcXPbI7VRxC23KHRELN4RHNsnSONpHueUR8rfsr8txR+e3v0T71/ZPyzDRlqjeyRSrKSFMAlynyaLJqicfrkHW7gPkMzkaZ2mTzpBebZmEMnkm7gxDZmYj3v+yvy3FP8As2/fhm3pfV/nm1r2tgACPnoJeGDEXnUTbWVWIHcuWbf8+YbzjW80cnuV7XmW4iYXOiyQHsGuSt6fs0P556/VkcUbs5Usflr3FExxiVfA7kKerqs92rjK885xwbFcpzXemBFJP5U2ohPmwWU6/wAXOnjcuXnjj2HoUafN38jE8SuaG8fqs8TMcSsbssrR3akixAL2Vsvn5Vh3OHhbeO2p537jsuhjN1rLEccoMa4Kx1TaeZ08bwmM+mDb7ZyV6ZGvj9R6x7aXLHSpkLHJlMwCZs4d/P5LJIsZLH7qLj864wbK5pZaiK3vNvxiyqXQOvVOac77f0iZi2Pcq+ombwjRVjm1b0JNZrowFWL+Ax/FUkaXumiQngMfoIFV7RWbaCIpy2TITHxWZnJvVTV+xZgirC7IXlgHsuBZUfgir3WL+E16Ndu+ui+uidDpJCDBZldug6rsm8aw44JBcxiMG+1dgqxk8iB2tZKuxxQzTJRN5gyk+ds0EI3lo/MA2WGyWPCWM3QeZrTmXcoBODGIc338zGlM0YOgupN6kXrbxFjmkhyeMbl3pJxAvQ2QSU03mWDxz/YF9wGqZ5yNf5DfU7hJq+dctozrR/6P/8QALREAAQMBBwIGAgMBAAAAAAAAAQACAwQFERITITFBIlEQFSMyNIEgoSQzQrH/2gAIAQMBAT8B8JqiOAYpDcvMJ5vjx6dysu0HalwCy7QbqHArzCaH5Mf2FBURzNxRm/8ACtrcm5kYveVT2drm1HU5GRo0CxPPCxSdkJGnpKqLOuObTHC79FUVbn3tcLnjceFTUNp4zI7hWdTEfyJfe5EmTQbISAdMYvTo3EdRTY3ADAVmA9MguV5jOuytCnIuqYvc39hU8zZ4xI3lVvr1MdPxuVIbhhHKwhzsvgK67RO2TPaERfumsAcWcKM6YXcKz/RnkpvsKDrr5HdgEf7EwgucViCc9t26Y4YQsTe6kcMbShpL9KXptFhHLVT9NfK3uAjpIoWNLdRqstnZOiZdsmRtwjRZTOynY1rbwENZPpSdVoMHZqrfQqY6jjYqUaYhwnaeo1Agi8J+yZ7QiQNSh1eo7ZRi4Fx5Vn+tNJU8bBVNO2ojMbuVZ9SSMiX3tWseo2TenVmoTpCR7SmyOAuwlOOPV+gV2YddlaFQTdTRe536Cp4WwRiNvHhWUWdc9hueFT2iL8qo6Xf9RjB6gsMg5WGQ8oRtHUVUWhidk0wxO/QVHRZF7nG953P4T08c7cMgvXl88Px5NOxWZaLdC1pWO0Xf5AXl803yZPoKGnjhbhjF3j//xAArEQABAwIEBQQDAQEAAAAAAAABAAIDBCEREhMxIiMyQVEQFDOBIEJxYZH/2gAIAQIBAT8B9IoHzHBgXs4Yvmf/AMWpRDZpKz0Tt2kL2cUnwv8AoqWF8RwePwpaXU432aFPWnDThs1ZCblZWeVg3yshFwoa22lPdqqqXS4m3afSnhMzwwKtnBOlH0hBuX+rTO8hwTZGtPCE97SeMLSO7CrO23VFMPgk6Sp4jE8scqXlQPm77BMF8T2WYtYX90STcpu6f1FA4XCc4uYH90/fEKs5sTJvoqbho4wO5K/RSNIa0LKU1pxT2nMVlKjByOC/RR3onD/VPxUcZHZDoU73B2ANlqv8psr8RdPkcCbrVf5UL3F2BKPQo+GicfJVLzoHw990yxwPdDi5bkRgcCmbp/UUBjYI8PLannE4DsqzlRMh+1TzGF4eFWwAc6PpKHFvujg+zrFCIA45gnRtJJzBDBnRcqzf6qKEfPJ0tU8pmeXu9KWq0+B92lT0VtSG7VnIsVizwsWeFnJsFDRYDUns1VVVq8LbNH4RTviOLCveRS/Oz7CMdEdnELJRt/Yle9ij+Fl/JUsz5TmefX//xABAEAACAQIDBAcEBwcDBQAAAAABAgMAEQQSIRMxQVEFECIjMmFxFEJSgSAzkZKhscEGJDA0YnLRFXOiQ1NjgvD/2gAIAQEABj8C+n3cD257q7bxp871riV+7WmJX7tdlo3+dd7A4HO38TSs852S8uNd3EC3xHU1u8qMUqmJxa4fS16hJlU7YBltfde1HC7ZS4k2Z4D19KOHdDtA+zy79aKyIQeIOldqMK3NdDWeHvU8t4/giOJbn8qzHty/Ef0pxEPApdvICsRqGeNRIm00UgHtXFdJ4XJsozaeG58VjwPHQ0cPOu0ZPqZeKi+q+YrBgI14BZvPtX0p5yZO0zEKbdkcqwM2I7DwjvHPvZfB86wMc5VyrSYifjlTfb/7nQw8ZiRiTqD2DxAH5UL3oyR2SXnz9aMcqlWH0hFENT+FZEGvE86u6khSCUNxcVhXiiUxi7q4W2eJvdPO2op5cM7b2G0fip0saC6tbdyrRVFeM14jWqqaujNGSLHzqKeyjK4a6Cw0qTFCEO0szLEj3tGo1v66008anZLYM3InhVm0ceFuVGKVbMPoWG+tfrW8R/SnyBGtvDSBLefpSDEt+9xDJmXtrMnA5qUSszZfCpO6terO5CLzakhgG2ZmAzcBUkE4MRViufgazoQ6816zk+a76gwkClY03KfE7nealhjkLhGy351nQd6m7z8voHFOOynh9eoEoGsdzVmbfwFedbSVljTm1ZcJHnPxvX+o9JuZY75Y4r2BPPkAPxro/GYfo8YOf2gRsqLZWG+sR/uGsXFiEzqIrgX3a1JDiUKZXKh19azxMJE5rWlJiYwueNs1juok7zqerbIOxJ+fVYUkI3219erXdxq9ezwRrntq51pUu88rnKq77mvY5+kmfF8YcHDtcvqbgX9KwgwzQz4SMbHb58uVt9pAdVv9lYWHDnNDEw7ZFi7E6msR/uGukenpTI2z7sxoL6aGl6V6KxUkAxF5NniF3eVSQNnhmjOVlowzIBJa4ZeNXrTcd3U6W7Q1Hr1RDgO0flVuoeetCsdjRujkVftv/iukcSn18ODdo/I6An7DUvsDB8SH7+Lc9uBHOmwS9qWeCX2sq3Yy5Cw053sbj8Kg/vWik0iRxmftO+4C9YnBdFiLNYSybIdg3qTDjovNFG5TMJLaDytS9O9FA+0Ivh4sBvU+YqFuGbKfnRFEcteq1TR8M2lSycltR6rctKkm+BCaxXRUrhfbY8qMf+4Ddf8AHzqPpjCxj2rCjYdIYVhvHhzEcjuNbbB9L+wg/wDRxCMSnoy76xmB6Exwmx8iZWldcgycQvkd16jhmQpIsoDKd41rEjH9Hz4h9qbMk+zsPsqPEPjZcJI47UXtBuv2Ctth2xBEi5kfac+NbEzd3EC8kr8eZqSWMWBcsPLWklHvqDQ89OoUrfElTnzHUPWjUgjUszkLoKv7PN900Jp8NOMYFy+0IttoOTjj61/Ly/dNLiMPHPHKhuGVTSY6dRgulsNYvmGVZgKmIgkILn3aglkiw64iVO9Mls3prSxxzwKqiwAYaVtJumpI0sBsUkGX1qWNIZWVWIDZd+tRCRWUoctmFCm9aFQHyNTjzHUPWjUEcEjRkgsbUsceJmZ2NgAd5pLqkkg0dvrtf72Kp9lZZMPKjcDFsz/xDm/2Vs8JiUhkD2V00SRvgPGNvLcaSGaeUESZWVvWpI4mw6qiLvjQ5O7Bu19Tc1LgsJh8M1j2U2Ck7r1mXD4XNmRRH7MuZswJBHyFPipIsGiLk0bDrdg17EfYawM6y7NpISW2QygnOwqeKeRnIGYXoUfWhUA8jUsfNb0eq/PWlxa6x2yn+moY5YTNvKx8Gbhfy505csiqcm3dBnk0uSubSOMDXdUY9omcSdpBi4o5dLXzFFAdR51s2jD5u6yO+bfqEze8je63A1HKZHmjnKyxyPvI8/MbjTYaDHYbDosMZG2yj3R5VN0fgMUqvc5TlXgt99qn9mxrfu8W2bsqLAfKn6S9rzYZJBEbqu/hpaoo+k5hJJsVZbcAdbU2MY5Y7FR/VQPLXrVPhSojwPZNX6h5aUVYXU6EUkCLmTGdzHJ8FyM34XFSq5yyz4ado0+LvTmA/wDVQKmXa2EuIeSMoLm1hlI/qXQ24qTUUL5UM67EiPcpZDItvR1uP7q6LulpJmXFDkM/jH3lv86WYTCPZRxNfaiM+Abia6QltdUViT62r9oYz2bZobHzLViMCcTB7UZ84iv2iLio8QIWghihWN7m+6gqjKi6AUTz06ialkG7NpVxSSjeRr69Wu6rVHJYHZuHW/MVDhIkj0nabDO28X7VvUHeOKmv5YthTqjNGzJYe42XtI6m4DcqjmgVZZUzPF3jEZ7WLtm1sOZt5V0JBhrkRQKMze8M2h+e/wCdJiDnskcR7BsfAK6bbmqmv2hXGzrFnkut/etfStlHx1J5Chh4R2F/GrCtN3Dqdr9o6D16zhXPZfw+vU0PtMUslu1O75I4x/T8RrK2/herUYJCwRuK71PBh5isRFisZgy7S5mw8jthLMNM6OOfEUW6TxuGlTf/AKf0ecwkP/kk4ilxeIPbklG7cPKpGxPRZeRe7zDEFb5dN1qxnSKYNG9pFtmX8PzqXE7O0k8mbItbFdXPjbn1ZRrzrNF0mnkJYmUmr1sUPYj/AD67jeK7X1i+IfrRlyK0gUiLNuDc/wA6VZZtvj5nGSPPnKrxLHhTRuykqcuZTcV+tZ54A7br7q/lP+VB1wouNR2qZ3woLE3JzV/KD71F4MOEa1r3vX61scKu0ksTyvblUc+F7xMtpUDaqw5islwbca2cZ71hp5ef0RLEdR+NbRDY+8vKpYEyxGXQzcQvL0r2mePabTusNENM7fF6CjBto5JR40TW1K3hzcv8VoymvCa8JrVgKEcMbzOeAFSlDHnhG0yA+JeP2VFj8EZVjL6KG+ofl/g0JjAiSEd4V98/F5Vc6ufCvOjLIbsfpCWJrGspskvwn9KSaI9qNsy+tAM2zWR+0ze7ehIT+6q4hTX3Rpp+dPgYrfXbNb+ulSxxl2yXAY+8R5cBWIw+0ZsuG2ybhc2vanXE4faLaxyS6r5qahmweL2qjtJwII+Ic9a9twHZF89iNxPiX0osRYE3sKMcVnl5cB60ZZWzMf4GlBJ+9TnxrsSjN8LaGtK2zO7SXvnvremeRRmbUsBxoYoWD7PZ+HS1rUoAChbgW031rXaku3JdTRSLuk8t/wDF7udwOW+u0sT/ACrXDL96tMMn3q7Kxp8q72dz5X/gf//EACgQAQACAQMDBAEFAQAAAAAAAAEAESExQVFhcYEQkaGxwSAw0eHw8f/aAAgBAQABPyH9YFuW4p7szXcvwQq+GoEzO6IcvSir8ywpXUPclP7YkAtdAgB2Wt+No8QjYsYDk7cRiQ6tGh7TlTCRPjsmkUCpYoOmT8poOMMnbXJ16kQE+AW9mZGVwlSvOHxfxK/YRM+vA5eIcq3C0/CWx9VdUym3oBNPZN+GE2iLeCs2rLXaYLTyXQKeWuGWPBtTh+zEaQpDk2mDnL7TO6NvDH8B4gNJatN7TdTTbuihz45wcgRgyjkvXDX3Hx4Yx2vzNuaD+q7ZqLoOWE7y19XzNLwkXXadts9blKxkFxLYudZYpunliwNNIF2E0Nkx+ov79E6tLP0FfUZVgqcB1Hp0Ye6nhopgDz7y65aMCspLVZd7Vwo+c017TouDqv4jnG09ev6CR2mg5mHbyfV4Qy0aaAmq4o5GVNBdRqwavc6x0IFaQc+C5tjsYCVG2E6tQS/1FeLnbmXCngzQ78TAQdGs9Lit9R3mbqvKYXySg9YkaLCa60dI4QV5VjDp1uUDUX094CUfU7SWrb8/ExhoSnn2bT3mGQ8LB/UtVW1vLUY3qlj0HUeCPilqoRavIDVLpxLsDgUIHi9Pef4PMoqLcFqlnWA1akihGSELpo1wUbwSJdGq3Y3riKZ2inK5mCvDNJmXG2/+fRBC1xU0RPkWvoXEZ7IzL/kw4ZdGvpGu1RZJoBKC7esYKioFOLcRAdeSVcIprreVR5eLWyXDTO2azWJ/s8yqZGwTIdbfEYyWa5OhOt54jsKbW/0kMrXgsekYDt8w7dFfo1HB403lglr4soiOHo42+bttKL1l1Th+xSS1w1PdkTqJLSOuGjld4aY1u6TcDXqQoNFAFGuixP8Aa5JRZWC9dXpG3OC6qysXpZG7EF8pV2w7S+2lorRB7UuHV9BOjzD2S/PpkfKpQJQT2OSWEaA8v9RX3pnaao0weJRLT4Ga6T7QZ33Rg9O3pXYHsOZyrnn0AQ+zEsNshgicmBangMw6Ot0hoYO43qlmlW95ZQ7Z5tFgNykijSzRAe2yLa9DtKfnvgpIs6z4GabbJ5nSOpYz0PjELm1fE1e8Fn0TNOrDh2Ay1eYAAEyJK8Cq5V1sFWOW9yicUrBwjMheX8G50xuaaRZ0Yj5mfyepZcth0hhGDwOCD916M4O+ZaSf3AoMubmwDW0dJwkNdxPkTwf+SLyb4mr3jpeiYB1YpkxdLBiCzxNCOFQVHTyZZe1q5lr6MdL6ijpDpiMrWy5eyzaVAy0SyOCJHsLfKTiQr50lPuANKr8xG/tGGytLWNsmATYYySOwWyIuUb0EIixXb1/ENlykV91M+9LOr/kl5ugfD/cNDr6a40+yYN4lymh6TaEXbsdVwMoGH2eV0L/KzVbsuwblPcKQZdXBmpwnMXscuPWyQdID05qvVXXD1C94+uDUM4hWrMZMxUFrc2+YtkXtRh0cs0eZfWYY6L6A/MxmNUC/gA3uUlErn/U2jH0egs9J0CPnMsFpfE4lAprj0cjf4pQme3uRHEhd0K8q+SGV/sySKTiMsbb9t8kAxoRLx3YHw4V8AiWVKMMAD3KGppu6WZL8SzO5G6aTO95hs1Inmsz4IGtZlQHp4YqwSG2Wj1uKvwU9iHtl239KLdNICa0jsMEQUpMjGO+gYfQOQw9o1735me9sKaESumPlpReUnLDSUmg0Bo5dKg4EqAdC42rKOtYDBY7ZXCm3h21DoICNk1dMUQfE1s3DXUjG0L/UDrkh7TVnTmZQa3N3yxd2+oPFlegxxV5039D3Abbf3iWlUurtBlp90E79v8TBxA0q95SlFMwmjmo3itk8m8Z2h1YS4pJfIy0ZwUW0+ogPFlBQWADYCgleCWIAq7GCVZ8SApVaM6QFFaxYLtMZMvmcHSA0Ba8RX6rWfRL0nF4Zboqx47xhRpt1gAdxY33v4m/oadEsTaUmhiL6SksSirSkPBh1gTZQzkqjFsY2qZ+KylXXclUumwcMFDJqtpiY++FzPZfCR6irDLP+9iszwQlkmm60IwXZS7AWn8NYj7TFCzeYxpTtKBKrx51zx/2bSipthbbv9FM3WNhwziSU1fEw7SYXcGtF0zANKbapsdR9kXoNBNgWl6KdJllLIMq6qyXtLP2Ffc/op0rvP5iv6ilCovX4JWYayXHhWDDJrmBIJpJGe914Jh3DoN2mieCWTN45X8Rj7bX9T4z9k4Yf5Q2vdGE0LsgG9PEdTnTYVlv3iaAuKZyi25d4SvK72C6/BJZtoo6h7jdYjZ3ST3dKX2mBftYN9I804gDirAvuDoqdRZQywmsA0N9XvF4ppB2NiGxwj7j8RNGoX9gRapgwasWcfO8rAihV2RzmNTyL71aN84JcNeF2tWtPaNAbhzXHekwUABKGrTW4epgNtoUgf77iZ0fW2fdilt/btglc4NPZlD5iv1Cv4alLVdUy2O1X+4NQvYPaX+v/2gAMAwEAAgADAAAAEAAG+bkkhaAAFji+tw6qCC2Oa8+TNMqtCNijMDJ1oXvNOPgaqS9kkhMUBDatoiLbpBYtHjc40mT0WDL8cgNQo0Dguh4AANxhumwAAP/EACYRAQABAgQHAAMBAAAAAAAAAAEAEUEhMVFhcYGRobHR8BAgweH/2gAIAQMBAT8Q/FIkeeBeXC8CdP8AYckYK+Y8mZKeJcocQ+5ygqPs9P02KU/rtAK2rrkbBlFKVUsfUJbE4volDMvB9xGjRbP1JyPPkIB+aibfjKOHVsdYG4uI7FgiitDm67G2rOzJlzYieWYHtjdZMHE65kQdUy6ygiq76bO2j1j49buEyRR8coWwO1l9vHDBcHDV5ETUYFe+HhgBQYTN4TtDxAFBUlD2IqbWf5GXjODjoypLIeU5/wAhqVh1xmIjYfMcrcOhNdhHgymPEyJtIAbenWYg1q7wawh5YxDGaDxFRdRO5C6DU1wvWbXoSs4cmxMeHIsTY9CLQDhTC9cIqroPMdEuLzwjbg72X20RGaq+zpFVmjnueyGkwZm8GdoQ1SgSrRsjQ1d5lDcXo6TF2Z5Rn/JlHDo2esaYeA7lkjVRrnTTc21I66VWxZ2iQO17hnJcPcRUadm793lVbCcQ13dtCVM2nuLpMkUfP42rV/jtMBeLluHKL1KLc+oywLxPTLgnA9sRq1S7bhY5SqbpOou0IfNQNv0owjxwbS4ziTr/AJDmCjTzHCm/WscQqcA+5SkiPs9fz//EACYRAQABAwMDBAMBAAAAAAAAAAEAESFBMWFxUYGRocHR8BCx4SD/2gAIAQIBAT8Q/F6b7mPUfS5jY8o0hacI1jdmvAyw4/4u0yn2N5ZGl01d1gStQcsoZPb+wfI7f2IK1TqfbSqAxbm4yoFwH2d/xlb9DLCFq3y5WAK0qsdPvSVvWNexCp3278EXmVuWfGjANdxr4iA0Wev3JFVu2eHCTV6PtZv162sJ1ZdDNJoP79opUqzT5J6x/cRVKMwpNK/qEBbG8dH1p3CbwDxNFuwCmK+Ztsp9nUmnHV/c2JXsxXx/GdfRjrWC+ZuETzKFbMq9FBS+KTd+WXk9TLAoevVm58srdJet8U1llHVgqWAO0rF0WdtYxNKyOjScbPwx2CiTT5J6iOwLs5PL1enEILxZN5hVyzU7PUjBcv8ADkZQQVBpvz8ylq0cuSHFa5+IZKS7/EpaKrkwSooNVrt96wFbdzlwE1an8UaWUe5vEKyt01NkgOhU6Mr5Hf5lDRPLGxrOD7eXDpYy7BKkHAPd3/xa0mmGvA+P7LnzxWBquyCkA2zkPaXaH8//xAAoEAEBAAICAgICAQQDAQAAAAABEQAhMUFRYXGBkbGhECDB8DDR8eH/2gAIAQEAAT8Q/tjZMBXjBn/kboYMAvCr+D+8bRn3j+Uy4X8foFwUAcKb8DB10Q/bDPRkZx/R4/4GqIgKr4MaWkRQ/wDTnfrAwhz+xTXwBjUtBAolg1oVdXAHogEm22xtTp1ch0h0tCsAoXlJN6yUq6NIpo2x5CNMjE9mIcJ2moNPsMas9ADwjs8n1lpIJqJ9hp+zGmEpkHvv81iiiRObjx/fzdxcdhOh5yg5OVrsD/Ln4xgreyd7OWXgr6xHHvk0U3o6XRo2OQ2ZkaJaOoKwDsxQNkEksu4OzZQ06KQ1XBrbb2dpuYCvkQDT2dV0CXfGOypu++XigV7hesgLM5hHc2C1tHMYsnfGKE8nLYqM5wdTigkIk9AT5MGgBSdvAcPpv5x44xDSdI8I+TI/20Cq/KDdBnKGX2u8Hg6+cGraiFADgiO2o0XFsevThEbMha08bsz8I+yafzVbj0iWUHwLWb4J5yjfcbvzWJFgemGDO/mNMSfMLZ+4wVXBfqlKvAnrHot4AyVHQ15VXBIRZwIDNAFhVnOBiOwBY63kg6aDl0iKwfCfK7PsyRgw8DoPYmxx5/qqkoBVLAMBzCeM9Hr+TXDoriLyNzDqHfPJiVKsRWolA78KCIUVJvKg8yWG2/eTNAcH9Ax7Z0AbpPvHgYwuAvZb8TEIWE3gEBVjzD4Zvxn1MFoTQFB7MABxhkAknehdmw7wJSC423bMOwAltMkMefWrEgSDboK5vPdA3yr77PfziIomk8f0CszScKGkP0b+UxPXR7wFrIgvrhGfCP4wjgdawGrPDgO8rsyq5cATao6+DvG1lIqH3yv3MHUsl+doED2YGEufU6qIsxelYtpHE/7/ADx7SMAXUkkauIdb4cZ3GgqX6w/q0Afc4fWC2VaTkcATGtEovZyHDHxg9TR7Cn8ri0o7bw+cAwKWDXU9X9nHnG+IAOVesDUKl3tP86+jLVyNSDY8Ovl4+8FAF0B06PrGD3I6iw43vfnjAnVhIIHoV6JgkYPWLdAWZURXWGKY6EAO5IHADFMP+MGxEBHAsLbQApf73mifkkxfIhGwAr65mnHbNGhO67CXPFv6R5OURHhETnNAn6Hgeru618YZIuiPA7H04fVQM+Hr5HWHGENsv3G/yU+8TbWCRLg+DT8zLHECvy4cOagRPoMH5rhK8I6z0B9VafVJ95XGTPvAxaPVuX5c682KIxXobCmItnzUkINfAI7Qed5xkp5VcCIKxdZphQxnlOkAA/eVm/c5nLw5OvOa5A/v4muRdaM2IlOoAONf9qfjLC8oCdZbe1fEMB+n+kGAnBcOF/uDCOnDrl14bv8AGK/4fjWbe3WLxgfQn7uBVHambFP5mdBowZt8fSGAx8fQe0SqcJ2qjlC2j4WHgWgFMdwpnuSdURZCBTc9pBog95xb4zgvfbXbudZEkfpa1i8XjvL7TU9RCFNjGXOJxMFeBwNADoDbixArIgr1BMmoNTyi4yns+AJ+0wUVcmnKDyzCBgavlT+gYTsPrCcVV5V+89jfsMR5Bv5xA1JzkaHWsXF0CRN0Q5zk4M3Vi7ENgA6JJQg4f/lhOIlObbNmtjp4cFA7VAG0FJwVdqhGsVWiLREN4oDykqSDsg1A9YTKylSADoDrNta92qiZL7ejKtuoXqAmwHWt5YAkjcqj1GX1kJ5V/OEA6LXy44/pgl21H0n+cF5CTfKMMHwv3nqL9hm9aQn85OLAsUAfXOW35dQgHlUwVIBsCLBNhLoqXGCiBj8/uYfeG7OxMa4WN9ZumYsif4KmGkaJj5UiJyJqBUxHlMWY8WTsCsFfBk1E2nf4nWuxJ3OP6MK76dtT1d4OvohA4ZCX1khbegFAetrIZ0D7cofKfy4EIVjD7IT9h/jOVgx5ZP8AGN4eX53gpsY9ZuYMR9K/zcapE42Vl9Ku/OAQnYkYXLjxPOyGKPcHNeQQlvdQmC4dgZsKIIYkmdkO5z0tbLRtwQecy5cvPraq7YlL9eUNdCsvWdkwuhBWEQPcHDhLNMQJ6uMNQghgow/QEyFO6enU24pmqzeAEIrhzcYkgBtJZ6U3515wjqGWPQF/6xV28u3IGdm+MMR0d+U/omCRvo8A/wCSY9URXpP6Ai769pp+NmJWPBonrC8yqG/Pj05PngbxldxfP7iROMCvI5nUFaq0oxMHwQzHAZK/BkAACaJOxq+OK/wyslVmgaI3u18YW1KSQsRpDkc7cL10YJIXqau7kgGp1IItjB4x9v71X1AD0dBciHE+BGsKuTX3hq/RhcRInZ48uMYSC3/5BjbFAOROHK/tT41P5L95xj6aMTn2PZzjBBkQcB4T5xPNmw1V6OT7cYsfEWwLFX/J6muUzfMU4PaITgl3Kc92q0INaIDnIyYrz1RJndHePCk8Yeb45V8YZDGwjsm0AXe0MTwJkCJ8h6jBVixORX8nHbrO6ZPuW7VwLCq14Ha+jCmwInwd/LzgKw5wfrZ+XTfor9Yu27gg3AFCWUAOPpr5DBHk4QF2s3rnL8QEdQjdJOUOhC41G2ks3oOweS8XFEgYjj94PQGr9kdldLB81VipQBMgpryWQJ/klwgxRb4vM2dKw6FMDwGFK4ukwGJFSu8bsD9DUBKkbC3AdC0JeChQ8vzhFSQ/0+AcH57wapGgVfrA2NE1HfNx58V1wYQiHnUJq+iDpzj4wj/oywBW8P5ifo/1BtQlFGxMOoGdw9B4f4aYyDskONYVNmqOOQ+6cQUpQDBQCYOgUoYdCmh9acfxiAiuy+BwdY6MBxYl+8Pzj/74U09jRR584gcSFRqwfOH+p/vE6WF0nMvGNg02mfI/64ocEDtBuWSCrxMen7KeqIvZBImsp68k3TQrd7Dz7ZAm41FdK/R731jOkr2u/wCpl+0icjkOxwiAChWdvI9PZ7wHW/km+aNTwjThkF4OA9EoE8qcYLpAAstAcNFqIKkxUgBSUOhAa7N2wJSw9Nu/EZEtD4P6c1V96D9uAOjORsfVZZyJVPyflOMSZvc5F3ppA53esMYb48Ny0O7orTIIe7S7JgS6Fr3ioxIHyD4Pb9GXNmHB4A6A0GPP9ul06c9oOzJj84C/Kc/HPznUMQ4aVraLJcPsxzAL80KhSuhu3BhKtds2iRp6TaYO43tKgrWHkOvOIWt39RAFE4AJbuF0TZrRLIc0R5XeD4nCRMM5CAWBLHDaGU2brBsbIDvVVln/AAMqqboSDgcHEztrevHaDoJgA2TeXyHfp/GOzu9A6A6DwZcef7bhloNEYmP3gEB/6c7945sMFBfEWP0uKIjwdGjTZ7MuDDjQbG40Pow4Ntl6iYVqwCrowkAUoDkRq6rx3MHOPJdAvKGlazWEGkRroeK8GFdzzCPhTX2cILg7Q/w/UxAlXzl/4a4QI4CKP/ahg4MOVm/kH8YcC2cj/wAOJYbolH0BhoE9sz7TiRX8n4UMpNuVkv8Ad//Z';

function generarHeaderHTML() {
  const tpls = getTemplates();
  const texto = escapeHTML(tpls.encabezado).split('\n').map((linea, indice, todas) =>
    indice === todas.length - 1 ? `<i>${linea}</i>` : `<b>${linea}</b>`
  ).join('<br>');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;table-layout:fixed;">
    <tr>
      <td style="width:84%;padding:0 5pt 0 0;text-align:center;vertical-align:middle;font-size:12pt;line-height:1.5;">${texto}</td>
      <td style="width:16%;padding:0;text-align:right;vertical-align:middle;">
        <img src="${EMBLEMA_POLICIA_CIENTIFICA_DATA_URL}" alt="Superintendencia de Policía Científica" width="68" height="68" style="display:block;width:68px;height:68px;max-width:100%;object-fit:contain;margin-left:auto;border:0;">
      </td>
    </tr>
  </table>`;
}

function construirBloqueFirmaProfesionalHTML(clase = 'informe-firma-profesional') {
  const firma = typeof obtenerFirmaProfesionalActual === 'function'
    ? obtenerFirmaProfesionalActual()
    : '';
  const lineas = String(firma || '').split('\n').map(linea => linea.trim()).filter(Boolean);
  if (!lineas.length) return '';
  const contenido = lineas.map((linea, indice) =>
    '<div>' + (indice === 0 ? '<b>' + escapeHTML(linea) + '</b>' : escapeHTML(linea)) + '</div>'
  ).join('');
  return '<div class="' + clase + '" style="text-align:right;font-family:Times New Roman,Times,serif;font-size:12pt;line-height:1.15;margin-top:18pt;page-break-inside:avoid;break-inside:avoid;white-space:normal;">' + contenido + '</div>';
}

function construirHTMLCuerpoInforme(textoInforme) {
  const texto = typeof textoInforme === 'string'
    ? textoInforme
    : obtenerTextoInformeParaExportar();
  const headerHTML = generarHeaderHTML();

  let html = `<div style="text-align:center; font-size:12pt; line-height:1.5; margin-bottom:14pt;">${headerHTML}</div>`;

  texto.split('\n').forEach(linea => {
    const l = linea.trim();
    if (!l) return;

    const esNumInforme = l.startsWith('Informe Técnico Vial preliminar Nro.') || l.startsWith('INFORME TÉCNICO');
    const esReferenciaSrio = l.startsWith('Ref. Srio.');
    const esLugarFecha = l.startsWith('Ciudad Autónoma de Buenos Aires,');
    const esDestinatario = l === 'Sr. jefe' || l === 'División ingeniería Vial' ||
      l === 'Ciudad Autónoma de Buenos Aires' || l === 'S/D' ||
      l.startsWith('AL SEÑOR JEFE') || l.startsWith('S...');
    // Aceptar encabezados en texto plano, Markdown o con dos puntos finales.
    // Primero se retira el formato y luego la puntuación para no dejar ** visibles.
    const tituloPresentacion = l
      .replace(/^#{1,6}\s*/, '')
      .replace(/^\*\*(.*?)\*\*:?$/, '$1')
      .replace(/^__(.*?)__:?$/, '$1')
      .replace(/:\s*$/, '')
      .trim();
    const tituloNormalizado = tituloPresentacion.toLocaleUpperCase('es-AR');
    const titulosPrincipales = new Set([
      'OBJETOS DE LA INSPECCIÓN',
      'ELEMENTOS OFRECIDOS PARA ESTUDIO',
      'DILIGENCIAS PRACTICADAS',
      'CONCLUSIÓN'
    ]);
    const esTitulo = titulosPrincipales.has(tituloNormalizado);
    const esSubtitulo = /^(RELEVAMIENTO DEL ESCENARIO|INSPECCIÓN TÉCNICA DE LOS VEHÍCULOS|INSPECCION TÉCNICA DE LOS VEHÍCULOS|DAÑOS ESTRUCTURALES Y VESTIGIOS|SISTEMAS DE SEGURIDAD|ESTADO MECÁNICO|POSICIÓN FINAL Y ORIENTACIÓN)/i.test(tituloNormalizado);
    const identificacionVehiculo = l.match(/^((?:[a-z]\)\s*)?(?:•\s*)?)(VEHÍCULO\s+\d+\s*[—–-]\s*IDENTIFICACIÓN)\s*:\s*(.*)$/i);
    const apartadoVehiculo = l.match(/^(?:[b-d]\)\s*)?(Posición final y orientación|Daños estructurales y vestigios constatados|Sistemas de seguridad\s*\/\s*estado mecánico)\s*:\s*(.*)$/i);
    const apartadoEscenario = l.match(/^(Ubicación del relevamiento|Características y condiciones de la calzada|Iluminación|Estado de preservación de la escena|Observaciones y vestigios)\s*:\s*(.*)$/i);
    const esItemVehiculo = Boolean(identificacionVehiculo) || l.startsWith('•') || l.startsWith('VEHÍCULO') || l.startsWith('LUGAR DEL RELEVAMIENTO');

    if (esNumInforme) {
      html += `<p style="text-align:right; font-weight:normal; text-indent:0; margin:0; line-height:1.1;">${escapeHTML(l)}</p>`;
    } else if (esReferenciaSrio) {
      html += `<p style="text-align:right; font-weight:bold; text-decoration:underline; text-indent:0; margin:0; line-height:1.1;">${escapeHTML(l)}</p>`;
    } else if (esLugarFecha) {
      html += `<p style="text-align:right; text-indent:0; margin-bottom:16pt;">${escapeHTML(l)}</p>`;
    } else if (esDestinatario) {
      html += `<p style="text-align:left; font-weight:normal; text-indent:0; margin:0 0 2pt; line-height:1.15;">${escapeHTML(l)}</p>`;
    } else if (esTitulo) {
      html += `<p style="text-align:left; font-weight:bold; text-indent:0; margin-top:12pt; margin-bottom:6pt; text-transform:uppercase;">${escapeHTML(tituloPresentacion)}</p>`;
    } else if (esSubtitulo) {
      html += `<p style="text-align:left; font-weight:bold; text-decoration:underline; text-indent:0; margin-top:8pt; margin-bottom:4pt;">${escapeHTML(tituloPresentacion)}</p>`;
    } else if (identificacionVehiculo) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:18pt; margin-bottom:6pt; line-height:1.5;">${escapeHTML(identificacionVehiculo[1])}<b>${escapeHTML(identificacionVehiculo[2])}:</b> ${escapeHTML(identificacionVehiculo[3])}</p>`;
    } else if (apartadoVehiculo) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:18pt; margin-bottom:5pt; line-height:1.5;"><b>${escapeHTML(apartadoVehiculo[1])}:</b> ${escapeHTML(apartadoVehiculo[2])}</p>`;
    } else if (apartadoEscenario) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:12pt; margin-bottom:5pt; line-height:1.5;"><b>${escapeHTML(apartadoEscenario[1])}:</b> ${escapeHTML(apartadoEscenario[2])}</p>`;
    } else if (esItemVehiculo) {
      html += `<p style="text-align:justify; text-indent:0; margin-left:18pt; margin-bottom:6pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    } else {
      html += `<p style="text-align:justify; text-indent:1.25cm; margin-bottom:8pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    }
  });

  html += construirBloqueFirmaProfesionalHTML();
  return html;
}

function construirHTMLAnexoFotos(usarRutasMHTML) {
  const headerHTML = generarHeaderHTML();
  const { porPagina, cols, altoMM } = calcularPaginacionFotos();
  const numInf = document.getElementById('numInforme').value || '[XXXX]';
  const sumInf = document.getElementById('sumario').value || 'N/A';
  let htmlAnexo = '';

  for (let p = 0; p < fotosAnexo.length; p += porPagina) {
    const grupo = fotosAnexo.slice(p, p + porPagina);
    const salto = (usarRutasMHTML && p === 0) ? 'auto' : 'always';
    htmlAnexo += '<div class="anexo-fotos-pagina" style="page-break-before:' + salto + ';break-before:' + (salto === 'auto' ? 'auto' : 'page') + ';page-break-inside:avoid;break-inside:avoid;width:100%;">';
    htmlAnexo += '<div class="anexo-fotos-encabezado">' + headerHTML + '</div>';
    htmlAnexo += '<p class="anexo-fotos-titulo">ANEXO I — REGISTRO FOTOGRÁFICO</p>';
    htmlAnexo += '<p class="anexo-fotos-referencia">Informe Técnico N° ' + escapeHTML(numInf) + ' · Sumario N° ' + escapeHTML(sumInf) + '</p>';

    // Cada fila usa una tabla independiente: permite variar anchos y alturas
    // sin perder compatibilidad con Word ni alterar el orden correlativo.
    for (let r = 0; r < grupo.length; r += cols) {
      const fila = grupo.slice(r, r + cols);
      const fase = Math.floor(r / cols) % 3;
      let proporciones;
      let alturas;

      if (fila.length === 1) {
        proporciones = [100];
        alturas = [1.18];
      } else if (cols === 2) {
        proporciones = fase % 2 === 0 ? [62, 38] : [38, 62];
        alturas = fase % 2 === 0 ? [1.08, 0.84] : [0.84, 1.08];
      } else if (fila.length === 2) {
        proporciones = fase % 2 === 0 ? [60, 40] : [40, 60];
        alturas = fase % 2 === 0 ? [1.05, 0.86] : [0.86, 1.05];
      } else {
        const patronesAncho = [
          [46, 31, 23],
          [25, 43, 32],
          [32, 24, 44]
        ];
        const patronesAlto = [
          [0.94, 1.08, 0.78],
          [0.78, 1.05, 0.90],
          [0.87, 0.76, 1.08]
        ];
        proporciones = patronesAncho[fase];
        alturas = patronesAlto[fase];
      }

      const anchoTabla = fila.length === 1 ? 72 : 100;
      const sumaProporciones = proporciones.slice(0, fila.length).reduce((total, valor) => total + valor, 0);
      htmlAnexo += '<table class="anexo-fotos-tabla" align="center" style="width:' + anchoTabla + '%;table-layout:fixed;border-collapse:separate;border-spacing:5pt 4pt;margin:0 auto 3pt;">';
      htmlAnexo += '<tbody><tr style="page-break-inside:avoid;break-inside:avoid;">';

      for (let c = 0; c < fila.length; c++) {
        const idxGlobal = p + r + c;
        const foto = fila[c];
        const mime = String(foto.dataUrl || '').split(';')[0].slice(5) || 'image/jpeg';
        const extension = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
        const srcImg = usarRutasMHTML ? 'file:///C:/pericia_img_' + (idxGlobal + 1) + '.' + extension : foto.dataUrl;
        const factorAltura = alturas[c] || 1;
        const altoImagenMM = Math.max(30, Math.min(105, Math.round(altoMM * factorAltura)));
        const altoImgPx = Math.floor(altoImagenMM * 3.78);
        const anchoCelda = Math.round((proporciones[c] / sumaProporciones) * 100);
        const atributoAlto = usarRutasMHTML ? 'height="' + altoImgPx + '"' : '';
        const imgStyle = 'display:block;width:auto;max-width:100%;height:' + altoImagenMM + 'mm;object-fit:contain;margin:0 auto;border:0.5pt solid #444;';
        htmlAnexo += '<td width="' + anchoCelda + '%" style="width:' + anchoCelda + '%;border:0.8pt solid #111;padding:5pt 5pt 6pt;text-align:center;vertical-align:middle;page-break-inside:avoid;break-inside:avoid;">';
        htmlAnexo += '<img class="anexo-foto-img" src="' + srcImg + '" ' + atributoAlto + ' style="' + imgStyle + '">';
        const vehiculoAsociado = obtenerEtiquetaVehiculoAsociado(foto);
        const referenciaVehiculoHTML = vehiculoAsociado
          ? '<br><span style="font-size:8pt;">' + escapeHTML(vehiculoAsociado) + '</span>'
          : '';
        htmlAnexo += '<p class="anexo-foto-epigrafe" style="font-family:\'Times New Roman\',serif;font-size:9pt;line-height:1.1;margin:2pt 0 0;text-align:center;page-break-inside:avoid;break-inside:avoid;"><b>PLACA N° ' + (idxGlobal + 1) + ':</b> ' + escapeHTML(foto.epigrafe) + referenciaVehiculoHTML + '</p>';
        htmlAnexo += '</td>';
      }

      htmlAnexo += '</tr></tbody></table>';
    }

    // El sello aclaratorio se incorpora una sola vez, al cierre del anexo,
    // para evitar duplicarlo en cada página de un registro fotográfico extenso.
    if (p + grupo.length >= fotosAnexo.length) {
      htmlAnexo += construirBloqueFirmaProfesionalHTML('anexo-fotos-firma');
    }
    htmlAnexo += '</div>';
  }
  return htmlAnexo;
}
function construirHTMLCroquisAnexo(usarRutaMHTML) {
  const imgData = capturarCroquisParaExportacion();
  const headerHTML = generarHeaderHTML();
  const leer = id => document.getElementById(id)?.value?.trim() || '';
  const numInf = leer('numInforme') || '[XXXX]';
  const sumInf = leer('sumario') || 'N/A';
  const cv = leer('comisaria') || '[XX]';
  const fisc = obtenerOrganismoInterviniente() || '—';
  const carat = leer('caratula') || '—';
  const lugar = leer('lugarHecho') || '—';
  const cond = leer('croquisCondicion') || '—';
  const coop = leer('croquisCooperacion') || '—';
  const consigna = leer('consigna') || '—';
  const actuante = leer('croquisActuante') || '—';
  const orientacionCroquis = leer('croquisOrientacion') || 'portrait';
  const anchoRotulo = orientacionCroquis === 'landscape' ? '54%' : '48%';
  const maxAlturaImagen = orientacionCroquis === 'landscape' ? '145mm' : '205mm';
  const fechaRaw = leer('fechaInformeInput');
  const fecha = fechaRaw
    ? fechaRaw.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')
    : (document.getElementById('usarFechaSistema')?.checked
        ? new Intl.DateTimeFormat('es-AR').format(new Date())
        : '—');
  const srcImg = usarRutaMHTML ? 'file:///C:/pericia_croquis_anexo2.png' : imgData;

  return `
    <div class="pagina-anexo croquis-anexo-pagina">
      <div class="croquis-encabezado">${headerHTML}</div>
      <div class="croquis-titulo-anexo">ANEXO II — CROQUIS ILUSTRATIVO</div>
      <div class="croquis-marco-export">
        <img src="${srcImg}" ${usarRutaMHTML ? 'width="620" height="390"' : ''}
          style="display:block;width:100%;height:auto;max-height:${maxAlturaImagen};object-fit:contain;margin:0 auto;">
      </div>
      <table class="croquis-rotulo-export" style="width:${anchoRotulo};max-width:520px;margin:4pt 0 0 auto;border-collapse:collapse;font-family:'Times New Roman',Times,serif;font-size:9pt;line-height:1;">
        <tr>
          <td><b>Informe:</b> ${escapeHTML(numInf)}</td>
          <td><b>Fecha:</b> ${escapeHTML(fecha)}</td>
        </tr>
        <tr>
          <td><b>Sumario:</b> ${escapeHTML(sumInf)}</td>
          <td><b>Comisaría:</b> ${escapeHTML(cv)}</td>
        </tr>
        <tr>
          <td><b>Fiscalía:</b> UFLA ${escapeHTML(fisc)}</td>
          <td><b>Carátula:</b> ${escapeHTML(carat)}</td>
        </tr>
        <tr><td colspan="2"><b>Cooperación:</b> ${escapeHTML(coop)}</td></tr>
        <tr><td colspan="2"><b>Actuante / Perito:</b> ${escapeHTML(actuante)}</td></tr>
        <tr><td colspan="2"><b>Efectivo de consigna:</b> ${escapeHTML(consigna)}</td></tr>
        <tr><td colspan="2"><b>Lugar:</b> ${escapeHTML(lugar)}</td></tr>
        <tr><td colspan="2"><b>Condición:</b> ${escapeHTML(cond)}</td></tr>
        <tr><td colspan="2" class="croquis-firma-rotulo"><b>Firma:</b> ______________________________</td></tr>
        <tr><td colspan="2" class="croquis-area-rotulo">SECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL</td></tr>
      </table>
    </div>`;
}

function envolverEnMHTML(htmlBody, imagenesArr = []) {
  const boundary = "----=_NextPart_Pericias_CABA_2026";
  const locationEmblema = 'file:///C:/AutoPeritIA_emblema_policia_cientifica.jpg';
  const imagenes = Array.isArray(imagenesArr) ? [...imagenesArr] : [];
  if (String(htmlBody).includes(EMBLEMA_POLICIA_CIENTIFICA_DATA_URL)) {
    htmlBody = String(htmlBody).split(EMBLEMA_POLICIA_CIENTIFICA_DATA_URL).join(locationEmblema);
    if (!imagenes.some(imagen => imagen.location === locationEmblema)) {
      imagenes.unshift({
        dataUrl: EMBLEMA_POLICIA_CIENTIFICA_DATA_URL,
        location: locationEmblema,
        mime: 'image/jpeg'
      });
    }
  }
  let mhtml = 'MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="' + boundary + '"\r\n\r\n';
  mhtml += '--' + boundary + '\r\nContent-Type: text/html; charset="utf-8"\r\nContent-Transfer-Encoding: 8bit\r\n\r\n' + htmlBody + '\r\n\r\n';
  imagenes.forEach(imgObj => {
    const base64Clean = imgObj.dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const lineas76 = base64Clean.match(/.{1,76}/g).join('\r\n');
    mhtml += '--' + boundary + '\r\nContent-Location: ' + imgObj.location + '\r\nContent-Transfer-Encoding: base64\r\nContent-Type: ' + imgObj.mime + '\r\n\r\n' + lineas76 + '\r\n\r\n';
  });
  mhtml += '--' + boundary + '--';
  return mhtml;
}

function descargarWordSoloInforme() {
  const texto = obtenerTextoInformeParaExportar();
  if (!texto || texto.startsWith('Completá los datos')) return alert('Primero redactá el informe.');
  const htmlInforme = construirHTMLCuerpoInforme();
  const docSource = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>@page SectionInforme { size: 21.0cm 29.7cm; margin: 4.0cm 1.0cm 2.0cm 3.0cm; } div.SectionInforme { page: SectionInforme; } body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }</style></head><body><div class="SectionInforme">${htmlInforme}</div></body></html>`;
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob(['\ufeff', docSource], { type: 'application/msword;charset=utf-8' });
  descargarBlobTemporal(blob, `Informe_Tecnico_${numArchivo}_2026.doc`);
}


function imprimirInformeSolo() {
  const texto = obtenerTextoInformeParaExportar();
  if (!texto.trim() || texto.startsWith('Completá los datos')) {
    alert('Primero redactá el informe.');
    return;
  }

  const cuerpoHTML = construirHTMLCuerpoInforme();
  const numero = document.getElementById('numInforme')?.value || 'S-N';
  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) {
    alert('El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para este sitio y volvé a intentarlo.');
    return;
  }

  // Cada cara de una foja física recibe su leyenda: anverso numerado y reverso.
  // El contador alternado permite que las páginas 1/2 sean Foja 1/Vuelta,
  // las páginas 3/4 Foja 2/Vuelta, y así sucesivamente.
  const simbolosFojas = Array.from({ length: 200 }, (_, indice) =>
    indice % 2 === 0 ? String(Math.floor(indice / 2) + 1) : 'VUELTA'
  ).map(simbolo => '"' + simbolo + '"').join(' ');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Informe Técnico ${escapeHTML(numero)}</title>
<style>
  @counter-style fojas-cara {
    system: fixed;
    symbols: ${simbolosFojas};
    suffix: "";
  }
  @page {
    size: A4 portrait;
    margin: 4.0cm 1.0cm 2.0cm 3.0cm;
  }
  @page :right {
    @bottom-center {
      content: "FOJA " counter(page, fojas-cara);
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
    }
  }
  @page :left {
    @bottom-center {
      content: "VUELTA";
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
    }
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    font-family: "Times New Roman", Times, serif;
    font-size: 12pt;
    line-height: 1.5;
    color: #000;
  }
  p { orphans: 3; widows: 3; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>${cuerpoHTML}</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    if (!win.closed) win.print();
  }, 400);
}

function instalarBotonImprimirInforme() {
  const botonDescarga = Array.from(document.querySelectorAll('.btn-group button'))
    .find(boton => (boton.getAttribute('onclick') || '').trim() === 'descargarWordSoloInforme()');

  if (!botonDescarga || document.getElementById('btnImprimirInformeSolo')) return;

  const botonImprimir = document.createElement('button');
  botonImprimir.type = 'button';
  botonImprimir.id = 'btnImprimirInformeSolo';
  botonImprimir.className = 'btn-warning';
  botonImprimir.textContent = '🖨️ Imprimir Informe';
  botonImprimir.title = 'Imprime únicamente el informe técnico, sin anexos';
  botonImprimir.addEventListener('click', imprimirInformeSolo);
  botonDescarga.insertAdjacentElement('afterend', botonImprimir);
}

function descargarWordSoloAnexo() {
  if (fotosAnexo.length === 0) return alert('Cargá al menos una fotografía.');
  const htmlAnexo = construirHTMLAnexoFotos(true);
  const htmlCompleto = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>
  @page SectionAnexo { size:21cm 29.7cm;margin:1.2cm 1.4cm; }
  div.SectionAnexo { page:SectionAnexo; }
  body { font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;color:#000; }
  .anexo-fotos-pagina { page-break-inside:avoid;break-inside:avoid;width:100%; }
  .anexo-fotos-encabezado { text-align:center;font-size:9pt;line-height:1.05;margin:0 0 3pt; }
  .anexo-fotos-titulo { text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 3pt; }
  .anexo-fotos-firma { text-align:right;font-size:9pt;line-height:1;margin-top:3pt; }
  .anexo-fotos-referencia { text-align:center;font-size:9pt;line-height:1;margin:0 0 5pt; }
  .anexo-fotos-tabla { width:100%;table-layout:fixed;border-collapse:separate;border-spacing:5pt 4pt; }
  .anexo-fotos-tabla tr,.anexo-fotos-tabla td { page-break-inside:avoid;break-inside:avoid; }
  .anexo-foto-img { display:block;object-fit:contain; }
  .anexo-foto-epigrafe { font-family:"Times New Roman",serif;font-size:9pt;line-height:1.1;margin:2pt 0 0;text-align:center; }
  </style></head><body><div class="SectionAnexo">${htmlAnexo}</div></body></html>`;
  const imgsMhtml = fotosAnexo.map((f, i) => {
    const mime = String(f.dataUrl || '').split(';')[0].slice(5) || 'image/jpeg';
    const extension = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
    return {
      dataUrl: f.dataUrl,
      location: `file:///C:/pericia_img_${i + 1}.${extension}`,
      mime
    };
  });
  const mhtmlFinal = envolverEnMHTML(htmlCompleto, imgsMhtml);
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob([mhtmlFinal], { type: 'application/msword;charset=utf-8' });
  descargarBlobTemporal(blob, `Anexo_Fotografico_${numArchivo}_2026.doc`);
}

function descargarWordSoloCroquis() {
  dibujarCroquis();
  if(typeof actualizarFichaCroquis==='function')actualizarFichaCroquis();
  const dataUrl = capturarCroquisParaExportacion();
  const htmlCroquis = construirHTMLCroquisAnexo(true);
  const papel=document.getElementById('croquisPapel')?.value||'A4';
  const orientacion=document.getElementById('croquisOrientacion')?.value||'portrait';
  const dimensiones={A4:'21cm 29.7cm',A3:'29.7cm 42cm',A5:'14.8cm 21cm',Letter:'21.59cm 27.94cm',Legal:'21.59cm 35.56cm'};
  const tamanoBase=dimensiones[papel]||dimensiones.A4;
  const [anchoBase,altoBase]=tamanoBase.split(' ');
  const tamano=orientacion==='landscape' ? `${altoBase} ${anchoBase}` : tamanoBase;
  const htmlCompleto = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>
  @page SectionCroquis { size: ${tamano}; margin: 1.2cm; }
  div.SectionCroquis { page: SectionCroquis; }
  body { font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;color:#000;margin:0; }
  .pagina-anexo{font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;page-break-inside:avoid}
  .croquis-encabezado{text-align:center;font-size:10pt;line-height:1.1;margin-bottom:3pt}
  .croquis-titulo-anexo{text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 4pt}
  .croquis-marco-export{border:1pt solid #111;padding:3pt;text-align:center;width:100%;box-sizing:border-box}
  .croquis-rotulo-export{font-family:"Times New Roman",Times,serif;font-size:9pt;line-height:1;border:1pt solid #222;border-collapse:collapse;width:48%;margin:4pt 0 0 auto}
  .croquis-rotulo-export td{border:.5pt solid #777;padding:1.5pt 3pt;line-height:1;vertical-align:top}
  .croquis-firma-rotulo{height:18pt;text-align:right;vertical-align:bottom!important}
  .croquis-area-rotulo{text-align:center;font-size:9pt;font-weight:bold;line-height:1;border-top:1pt solid #111}
  </style></head><body><div class="SectionCroquis">${htmlCroquis}</div></body></html>`;
  const mhtmlFinal = envolverEnMHTML(htmlCompleto, [{
    dataUrl,
    location: 'file:///C:/pericia_croquis_anexo2.png',
    mime: 'image/png'
  }]);
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob([mhtmlFinal], { type: 'application/msword;charset=utf-8' });
  descargarBlobTemporal(blob, `Anexo_II_Croquis_${numArchivo}_2026.doc`);
}

function descargarWordElevacion() {
  const texto = document.getElementById('vistaNotaElevacion').innerText;
  const headerHTML = generarHeaderHTML();
  let htmlNota = `<div style="text-align:center; font-size:12pt; line-height:1.5; margin-bottom:14pt;">${headerHTML}</div>`;
  texto.split('\n').forEach((linea, idx) => {
    const l = linea.trim();
    if (!l) return;
    if (idx <= 1) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin-bottom:2pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('Ciudad Autónoma de Buenos Aires,')) {
      htmlNota += `<p style="text-align:right; text-indent:0; margin-top:8pt; margin-bottom:12pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('A la Fiscalía') || l.startsWith('S...')) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin-bottom:4pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('VEHÍCULO') || l.startsWith('LUGAR DEL RELEVAMIENTO')) {
      htmlNota += `<p style="text-align:left; text-indent:0; margin-left:18pt; margin-bottom:4pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    } else {
      htmlNota += `<p style="text-align:justify; text-indent:1.25cm; margin-bottom:8pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    }
  });

  const docSource = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>@page SectionElevacion { size: 21.0cm 29.7cm; margin: 2.5cm 2.0cm 2.0cm 2.5cm; } div.SectionElevacion { page: SectionElevacion; } body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }</style></head><body><div class="SectionElevacion">${htmlNota}</div></body></html>`;
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob(['\ufeff', docSource], { type: 'application/msword;charset=utf-8' });
  descargarBlobTemporal(blob, `Nota_Elevacion_${numArchivo}_2026.doc`);
}

function imprimirPDFCompleto() {
  const texto = obtenerTextoInformeParaExportar();
  if (!texto || texto.startsWith('Completá los datos')) return alert('Primero redactá el informe.');
  const cuerpoHTML = construirHTMLCuerpoInforme();
  const opcionesDocumentales = obtenerSeleccionDocumentalElevacion();
  const anexoFotosHTML = opcionesDocumentales.fotos && fotosAnexo.length > 0 ? construirHTMLAnexoFotos(false) : '';
  const hayCroquis = Boolean(croquisFijadoDataUrl || (Array.isArray(elementosCroquis) && elementosCroquis.length > 0));
  const anexoCroquisHTML = opcionesDocumentales.croquis && hayCroquis ? construirHTMLCroquisAnexo(false) : '';

  const papelCroquis = document.getElementById('croquisPapel')?.value || 'A4';
  const orientacionCroquis = document.getElementById('croquisOrientacion')?.value || 'portrait';
  const dimensionesCroquis = { A4: '21cm 29.7cm', A3: '29.7cm 42cm', A5: '14.8cm 21cm', Letter: '21.59cm 27.94cm', Legal: '21.59cm 35.56cm' };
  const tamanoBaseCroquis = dimensionesCroquis[papelCroquis] || dimensionesCroquis.A4;
  const [anchoBaseCroquis,altoBaseCroquis] = tamanoBaseCroquis.split(' ');
  const tamanoCroquis = orientacionCroquis === 'landscape' ? `${altoBaseCroquis} ${anchoBaseCroquis}` : tamanoBaseCroquis;
  const win = window.open('', '_blank', 'width=900,height=1100');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Informe Técnico</title><style>@page { size: A4 portrait; margin: 4.0cm 1.0cm 2.0cm 3.0cm; } @page fotos { size:A4 portrait; margin:1.2cm 1.4cm; } @page anexo { size: ${tamanoCroquis}; margin: 1.2cm; } * { box-sizing: border-box; } html, body { margin: 0; padding: 0; font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; } .pagina-anexo { page: anexo; page-break-before: always; break-before: page; width: 100%; }
  .croquis-encabezado{text-align:center;font-size:10pt;line-height:1.1;margin-bottom:3pt}
  .croquis-titulo-anexo{text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 4pt}
  .croquis-marco-export{border:1pt solid #111;padding:3pt;text-align:center;width:100%;box-sizing:border-box}
  .croquis-rotulo-export{font-family:"Times New Roman",Times,serif;font-size:9pt;line-height:1;border:1pt solid #222;border-collapse:collapse;width:48%;margin:4pt 0 0 auto}
  .croquis-rotulo-export td{border:.5pt solid #777;padding:1.5pt 3pt;line-height:1;vertical-align:top}
  .croquis-firma-rotulo{height:18pt;text-align:right;vertical-align:bottom}
  .croquis-area-rotulo{text-align:center;font-size:9pt;font-weight:bold;line-height:1;border-top:1pt solid #111}
  .anexo-fotos-pagina{page:fotos;page-break-inside:avoid;break-inside:avoid;width:100%}
  .anexo-fotos-encabezado{text-align:center;font-size:9pt;line-height:1.05;margin:0 0 3pt}
  .anexo-fotos-titulo{text-align:center;font-size:12pt;font-weight:bold;text-decoration:underline;margin:0 0 3pt}
  .anexo-fotos-firma{text-align:right;font-size:9pt;line-height:1;margin-top:3pt}
  .anexo-fotos-referencia{text-align:center;font-size:9pt;line-height:1;margin:0 0 5pt}
  .anexo-fotos-tabla{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:5pt 4pt}
  .anexo-fotos-tabla tr,.anexo-fotos-tabla td{page-break-inside:avoid;break-inside:avoid}
  .anexo-foto-img{display:block;object-fit:contain}
  .anexo-foto-epigrafe{font-family:"Times New Roman",serif;font-size:9pt;line-height:1.1;margin:2pt 0 0;text-align:center}
  </style></head><body>${cuerpoHTML}${anexoFotosHTML}${anexoCroquisHTML}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 450);
}

function imprimirElevacion() {
  const texto = document.getElementById('vistaNotaElevacion').innerText;
  const headerHTML = generarHeaderHTML();
  let htmlNota = `<div style="text-align:center; font-size:12pt; line-height:1.5; margin-bottom:14pt;">${headerHTML}</div>`;
  texto.split('\n').forEach((linea, idx) => {
    const l = linea.trim();
    if (!l) return;
    if (idx <= 1) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin:0 0 2pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('Ciudad Autónoma de Buenos Aires,')) {
      htmlNota += `<p style="text-align:right; text-indent:0; margin:8pt 0 12pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('A la Fiscalía') || l.startsWith('S...')) {
      htmlNota += `<p style="text-align:left; font-weight:bold; text-indent:0; margin:0 0 4pt;">${escapeHTML(l)}</p>`;
    } else if (l.startsWith('VEHÍCULO') || l.startsWith('LUGAR DEL RELEVAMIENTO')) {
      htmlNota += `<p style="text-align:left; text-indent:0; margin:0 0 4pt 18pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    } else {
      htmlNota += `<p style="text-align:justify; text-indent:1.25cm; margin:0 0 8pt; line-height:1.5;">${escapeHTML(l)}</p>`;
    }
  });

  const win = window.open('', '_blank', 'width=850,height=1000');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Nota de Elevación</title><style>@page { size: A4 portrait; margin: 2.5cm 2.0cm 2.0cm 2.5cm; } body { margin: 0; font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }</style></head><body>${htmlNota}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 350);
}

// ==========================================
// DOCUMENTACIÓN SELECCIONABLE PARA ELEVACIÓN
// ==========================================
function obtenerSeleccionDocumentalElevacion() {
  return {
    fotos: Boolean(document.getElementById('elevacionIncluirFotos')?.checked),
    croquis: Boolean(document.getElementById('elevacionIncluirCroquis')?.checked),
    otros: Boolean(document.getElementById('elevacionIncluirOtros')?.checked)
  };
}

function actualizarDisponibilidadOpcionesElevacion() {
  const fotos = document.getElementById('elevacionIncluirFotos');
  const croquis = document.getElementById('elevacionIncluirCroquis');
  if (!fotos || !croquis) return;

  const hayFotos = Array.isArray(fotosAnexo) && fotosAnexo.length > 0;
  const hayCroquis = Boolean(croquisFijadoDataUrl || (Array.isArray(elementosCroquis) && elementosCroquis.length > 0));

  if (fotos.dataset.disponible !== String(hayFotos)) {
    fotos.checked = hayFotos;
    fotos.dataset.disponible = String(hayFotos);
  }
  if (croquis.dataset.disponible !== String(hayCroquis)) {
    croquis.checked = hayCroquis;
    croquis.dataset.disponible = String(hayCroquis);
  }

  fotos.disabled = !hayFotos;
  croquis.disabled = !hayCroquis;
  const estadoFotos = document.getElementById('elevacionEstadoFotos');
  const estadoCroquis = document.getElementById('elevacionEstadoCroquis');
  if (estadoFotos) estadoFotos.textContent = hayFotos ? fotosAnexo.length + ' fotografía(s) disponibles' : 'Sin fotografías cargadas';
  if (estadoCroquis) estadoCroquis.textContent = hayCroquis ? 'Croquis disponible' : 'Sin croquis fijado';
}

function inicializarOpcionesDocumentacionElevacion() {
  const resumen = document.getElementById('elevacionResumenVehiculos');
  if (!resumen || document.getElementById('elevacionDocumentacionOpciones')) return;

  const panel = document.createElement('div');
  panel.id = 'elevacionDocumentacionOpciones';
  panel.style.cssText = 'margin:12px 0;padding:12px 14px;border:1px solid var(--border);border-radius:8px;background:#172033;';
  panel.innerHTML = `
    <div style="font-weight:700;margin-bottom:9px;">Documentación que se incluye en la elevación y en la impresión conjunta</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:9px;">
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirInforme" checked disabled>
        <span>Informe Técnico (incluido)</span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirFotos">
        <span>Anexo I — Registro fotográfico <small id="elevacionEstadoFotos" style="display:block;color:var(--muted);font-weight:400;">Sin fotografías cargadas</small></span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirCroquis">
        <span>Anexo II — Croquis ilustrativo <small id="elevacionEstadoCroquis" style="display:block;color:var(--muted);font-weight:400;">Sin croquis fijado</small></span>
      </label>
      <label style="display:flex;align-items:center;gap:8px;margin:0;">
        <input type="checkbox" id="elevacionIncluirOtros">
        <span>Otra documentación (se adjunta por separado)</span>
      </label>
    </div>
    <div style="margin-top:9px;">
      <input type="text" id="elevacionOtrosDetalle" placeholder="Detalle de la otra documentación (opcional)" disabled style="width:100%;">
    </div>
    <small style="display:block;margin-top:7px;color:var(--muted);">Desmarcá los anexos que no correspondan. La selección también determina qué anexos se incorporan al PDF conjunto y al cálculo de fojas.</small>
  `;

  resumen.parentElement.insertAdjacentElement('beforebegin', panel);

  ['elevacionIncluirFotos', 'elevacionIncluirCroquis', 'elevacionIncluirOtros'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      const otros = document.getElementById('elevacionIncluirOtros');
      const detalle = document.getElementById('elevacionOtrosDetalle');
      if (detalle) detalle.disabled = !otros?.checked;
      recalcularFojasTotales();
    });
  });
  document.getElementById('elevacionOtrosDetalle')?.addEventListener('input', actualizarNotaElevacion);

  actualizarDisponibilidadOpcionesElevacion();
}

// El script se carga al final del documento; los controles se crean con el DOM disponible.
inicializarOpcionesDocumentacionElevacion();
inicializarCamaraFotografica();
instalarBotonImprimirInforme();

