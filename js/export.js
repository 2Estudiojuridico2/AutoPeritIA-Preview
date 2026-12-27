// ==========================================
// 3. FOJAS, ANEXOS, NOTA DE ELEVACIÓN Y DOC/PDF
// ==========================================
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

function recalcularFojasTotales() {
  const texto = obtenerTextoInformeParaExportar();
  const lineasEstimadas = texto.split('\n').reduce((acc, linea) => acc + Math.max(1, Math.ceil(linea.length / 72)), 0);

  // Solo se computan los anexos seleccionados para la elevación e impresión conjunta.
  const paginasInforme = texto.startsWith('Completá los datos')
    ? 1
    : Math.max(1, Math.ceil((lineasEstimadas + 8) / 25));
  const { totalPagsAnexo } = calcularPaginacionFotos();
  const opciones = obtenerSeleccionDocumentalElevacion();
  const paginasFotosSeleccionadas = opciones.fotos ? totalPagsAnexo : 0;
  const hayCroquis = Boolean(croquisFijadoDataUrl || (Array.isArray(elementosCroquis) && elementosCroquis.length > 0));
  const paginasCroquisSeleccionadas = opciones.croquis && hayCroquis ? 1 : 0;

  // Anverso y reverso son caras de una misma foja física.
  const totalCarasImpresas = paginasInforme + paginasFotosSeleccionadas + paginasCroquisSeleccionadas;
  const totalFojasFisicas = Math.max(1, Math.ceil(totalCarasImpresas / 2));

  const campoFojas = document.getElementById('cantFojas');
  if (campoFojas) campoFojas.value = String(totalFojasFisicas);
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
  const fisc = document.getElementById('fiscalia').value || 'OESTE';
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

  const perfilProfesional = window.AUTOPERITIA_PERFIL && typeof window.AUTOPERITIA_PERFIL === 'object'
    ? window.AUTOPERITIA_PERFIL
    : null;
  const identificacionProfesional = perfilProfesional
    ? [
        perfilProfesional.hierarchy,
        perfilProfesional.legajo ? 'Legajo Nº ' + perfilProfesional.legajo : '',
        perfilProfesional.displayName
      ].map(valor => String(valor || '').trim()).filter(Boolean).join(', ')
    : 'Oficial Mayor, Legajo Nº 11500, Lionel Nicolás ZURITA';

  const nota = `Sección Investigación Científica Vial
Informe Técnico Nº ${num}/2026

Ciudad Autónoma de Buenos Aires, ${dia} de ${mes} de ${anio}.

A la Fiscalía Flagrancia ${fisc}
S................/................D.

Tengo el agrado de dirigirme a Ud., en relación al Sumario N° ${sum}/2026, instruidas por la CV ${cv}, caratulado ${carat}, con el fin de remitir el trabajo realizado por ${identificacionProfesional}, numerario de esta Sección Investigación Científica Vial,

${resumenLineas}

Documentación que se eleva:
${documentacion.join('\n')}

En tal sentido se adjunta un Informe Técnico, el cual consta de ${numeroALetrasFojas(fojas)} fojas útiles. Sin otro particular, saludo a Ud. muy atte.-`;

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

const EMBLEMA_POLICIA_CIENTIFICA_DATA_URL = 'data:image/webp;base64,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';

function generarHeaderHTML() {
  const tpls = getTemplates();
  const texto = escapeHTML(tpls.encabezado).split('\\n').map((linea, indice, todas) =>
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

function construirHTMLCuerpoInforme(textoInforme) {
  const texto = typeof textoInforme === 'string'
    ? textoInforme
    : obtenerTextoInformeParaExportar();
  const tpls = getTemplates();
  const headerHTML = generarHeaderHTML();
  const firmaHTML = escapeHTML(tpls.firma).split('\n').map((l, i) => i === 0 ? `<b>${l}</b>` : l).join('<br>');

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
    const tituloNormalizado = l
      .replace(/^#{1,6}\s*/, '')
      .replace(/^\*\*(.*)\*\*$/, '$1')
      .replace(/:\s*$/, '')
      .trim()
      .toLocaleUpperCase('es-AR');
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
      html += `<p style="text-align:left; font-weight:bold; text-indent:0; margin-top:12pt; margin-bottom:6pt; text-transform:uppercase;">${escapeHTML(l)}</p>`;
    } else if (esSubtitulo) {
      html += `<p style="text-align:left; font-weight:bold; text-decoration:underline; text-indent:0; margin-top:8pt; margin-bottom:4pt;">${escapeHTML(l)}</p>`;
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

  html += `<div style="text-align:right; font-size:12pt; line-height:1.5; margin-top:20pt;">${firmaHTML}</div>`;
  return html;
}

function construirHTMLAnexoFotos(usarRutasMHTML) {
  const tpls = getTemplates();
  const headerHTML = generarHeaderHTML();
  const firmaHTML = escapeHTML(tpls.firma).split('\n').map((linea, indice) => indice === 0 ? '<b>' + linea + '</b>' : linea).join('<br>');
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

    htmlAnexo += '<div class="anexo-fotos-firma">' + firmaHTML + '</div>';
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
  const fisc = leer('fiscalia') || '—';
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
  const locationEmblema = 'file:///C:/AutoPeritIA_emblema_policia_cientifica.webp';
  const imagenes = Array.isArray(imagenesArr) ? [...imagenesArr] : [];
  if (String(htmlBody).includes(EMBLEMA_POLICIA_CIENTIFICA_DATA_URL)) {
    htmlBody = String(htmlBody).split(EMBLEMA_POLICIA_CIENTIFICA_DATA_URL).join(locationEmblema);
    if (!imagenes.some(imagen => imagen.location === locationEmblema)) {
      imagenes.unshift({
        dataUrl: EMBLEMA_POLICIA_CIENTIFICA_DATA_URL,
        location: locationEmblema,
        mime: 'image/webp'
      });
    }
  }
  let mhtml = `MIME-Version: 1.0\\r\\nContent-Type: multipart/related; boundary="${boundary}"\\r\\n\\r\\n`;
  mhtml += `--${boundary}\\r\\nContent-Type: text/html; charset="utf-8"\\r\\nContent-Transfer-Encoding: 8bit\\r\\n\\r\\n${htmlBody}\\r\\n\\r\\n`;
  imagenes.forEach(imgObj => {
    const base64Clean = imgObj.dataUrl.replace(/^data:image\\/\\w+;base64,/, '');
    const lineas76 = base64Clean.match(/.{1,76}/g).join('\\r\\n');
    mhtml += `--${boundary}\\r\\nContent-Location: ${imgObj.location}\\r\\nContent-Transfer-Encoding: base64\\r\\nContent-Type: ${imgObj.mime}\\r\\n\\r\\n${lineas76}\\r\\n\\r\\n`;
  });
  mhtml += `--${boundary}--`;
  return mhtml;
}

function descargarWordSoloInforme() {
  const texto = obtenerTextoInformeParaExportar();
  if (!texto || texto.startsWith('Completá los datos')) return alert('Primero redactá el informe.');
  const htmlInforme = construirHTMLCuerpoInforme();
  const docSource = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><style>@page SectionInforme { size: 21.0cm 29.7cm; margin: 4.0cm 1.0cm 2.0cm 3.0cm; } div.SectionInforme { page: SectionInforme; } body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; }</style></head><body><div class="SectionInforme">${htmlInforme}</div></body></html>`;
  const numArchivo = (document.getElementById('numInforme').value || 'S-N').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blob = new Blob(['\ufeff', docSource], { type: 'application/msword;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Informe_Tecnico_${numArchivo}_2026.doc`;
  link.click();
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
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Anexo_Fotografico_${numArchivo}_2026.doc`;
  link.click();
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
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Anexo_II_Croquis_${numArchivo}_2026.doc`;
  link.click();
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
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Nota_Elevacion_${numArchivo}_2026.doc`;
  link.click();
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

