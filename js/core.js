// ==========================================
// 1. PLANTILLAS, NAVEGACIÓN, VEHÍCULOS E IA
// ==========================================
function obtenerPerfilProfesionalActivo() {
  const perfil = window.AUTOPERITIA_PERFIL;
  return perfil && typeof perfil === 'object' ? perfil : null;
}

function obtenerFirmaProfesionalActual() {
  const perfil = obtenerPerfilProfesionalActivo();
  // El sello se construye exclusivamente con campos estructurados del perfil
  // autenticado. El antiguo campo de texto libre no puede reemplazar su formato.
  if (!perfil) return '';
  const nombre = String(perfil.professionalName || '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-AR');
  // Sin apellido y nombres cargados expresamente, no emitir una aclaración incompleta.
  if (!nombre) return '';
  const jerarquia = String(perfil.hierarchy || '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-AR');
  const legajoCrudo = String(perfil.legajo || '').trim().replace(/^LP\s*/i, '').trim();
  const legajo = legajoCrudo ? 'LP ' + legajoCrudo : '';
  const titulo = String(perfil.professionalTitle || '').trim().replace(/\s+/g, ' ');
  const especialidad = String(perfil.specialization || '').trim().replace(/\s+/g, ' ');
  const primera = [jerarquia, legajo, nombre].filter(Boolean).join(' ');
  const segunda = titulo && especialidad
    ? titulo + ' con especialidad en ' + especialidad
    : (titulo || (especialidad ? 'Especialidad en ' + especialidad : ''));
  // El bloque profesional aprobado consta de dos líneas: identificación y credencial.
  return [primera, segunda].filter(Boolean).join('\n');
}

function construirPresentacionProfesionalInforme() {
  const perfil = obtenerPerfilProfesionalActivo();
  if (!perfil) {
    return '';
  }
  const jerarquia = String(perfil.hierarchy || '').trim();
  const legajo = String(perfil.legajo || '').trim();
  const nombre = String(perfil.displayName || '').trim();
  const titulo = String(perfil.professionalTitle || '').trim();
  const especialidad = String(perfil.specialization || '').trim();
  const credencial = titulo && especialidad
    ? titulo + ' con especialidad en ' + especialidad
    : (titulo || (especialidad ? 'con especialidad en ' + especialidad : ''));
  const datos = [jerarquia, legajo ? 'Legajo Nº ' + legajo : '', nombre, credencial].filter(Boolean);
  return 'Quien suscribe, ' + datos.join(', ');
}

const DEFAULT_TEMPLATES = {
  encabezado: `POLICÍA DE LA CIUDAD\nGOBIERNO DE LA CIUDAD AUTÓNOMA DE BUENOS AIRES\nMINISTERIO DE SEGURIDAD\n"2026 - Año del 30º Aniversario de la sanción de la Constitución de la Ciudad Autónoma de Buenos Aires."`,
  objetos: `Efectuar la inspección técnica detallada de los vehículos precedentemente identificados, consignando la descripción de daños estructurales, el relevamiento de vestigios accidentológicos y la inspección ocular del escenario del hecho, complementado con la correspondiente fijación fotográfica.\nSe hace constar que la ubicación analítica de los daños se consigna desde la posición del conductor (de atrás hacia adelante y de izquierda a derecha).-`,
  remision: `Se sugiere respetuosamente al magistrado actuante que, de requerirse la determinación de la mecánica secuencial del hecho, atribución de roles (embestidor/embestido) o cálculo de velocidades de impacto, se gire copia íntegra de las actuaciones y material de videograbación disponible a la División Ingeniería Vial (ingenieriavialcaba@gmail.com, Av. Ramón Castillo 1720, 9° piso, CABA).-`,
  firma: ''
};

let db;
let fotosAnexo = [];
let informeActualId = null;
let croquisFijadoDataUrl = null;
let textoEditadoManualmente = false;

let vehiculosList = [
  { tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '', sistemas: '' }
];

function detectarOrigenDispositivo() {
  const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return esMovil ? 'Móvil (Vía Pública)' : 'PC (Oficina)';
}

function getTemplates() {
  const saved = JSON.parse(localStorage.getItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('pericias_caba_templates_v6') : 'pericias_caba_templates_v6') || 'null') || DEFAULT_TEMPLATES;
  const perfil = obtenerPerfilProfesionalActivo();
  return { ...saved, firma: obtenerFirmaProfesionalActual() };
}

function cargarPlantillasGenericas() {
  const saved = getTemplates();
  document.getElementById('tplEncabezado').value = saved.encabezado;
  document.getElementById('tplObjetos').value = saved.objetos;
  document.getElementById('tplRemision').value = saved.remision;
  document.getElementById('tplFirma').value = saved.firma;
  actualizarBanners();
}

function guardarPlantillasGenericas() {
  const data = {
    encabezado: document.getElementById('tplEncabezado').value.trim(),
    objetos: document.getElementById('tplObjetos').value.trim(),
    remision: document.getElementById('tplRemision').value.trim(),
    firma: document.getElementById('tplFirma').value.trim()
  };
  localStorage.setItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('pericias_caba_templates_v6') : 'pericias_caba_templates_v6', JSON.stringify(data));
  actualizarBanners();
  alert('Configuración guardada.');
}

function actualizarBanners() {
  const tpls = getTemplates();
  const encabezado = String(tpls.encabezado || '');
  ['bannerPrimeraPagina', 'bannerElevacion'].forEach(id => {
    const banner = document.getElementById(id);
    if (!banner) return;
    const fragmento = document.createDocumentFragment();
    const lineas = encabezado.split('\n');
    lineas.forEach((linea, indice) => {
      const elemento = document.createElement(indice === lineas.length - 1 ? 'em' : 'strong');
      elemento.textContent = linea;
      fragmento.appendChild(elemento);
      if (indice < lineas.length - 1) fragmento.appendChild(document.createElement('br'));
    });
    banner.replaceChildren(fragmento);
  });
}

function escapeAttr(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function generarIdentificadorVehiculo() {
  return 'vehiculo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function asegurarIdentificadoresVehiculos() {
  const idsUtilizados = new Set();
  vehiculosList.forEach(vehiculo => {
    let id = String(vehiculo.vehiculoId || '');
    if (!id || idsUtilizados.has(id)) {
      do {
        id = generarIdentificadorVehiculo();
      } while (idsUtilizados.has(id));
    }
    vehiculo.vehiculoId = id;
    idsUtilizados.add(id);
  });
}

function renderizarVehiculos() {
  asegurarIdentificadoresVehiculos();
  if (typeof actualizarSelectorVehiculoToma === 'function') actualizarSelectorVehiculoToma();
  document.getElementById('vehiculosCount').textContent = vehiculosList.length;
  const cont = document.getElementById('contenedorVehiculos');
  cont.innerHTML = '';

  vehiculosList.forEach((v, idx) => {
    const box = document.createElement('div');
    box.className = 'vehiculo-box';
    box.innerHTML = `
      <div class="vehiculo-header">
        <span>VEHÍCULO ${idx + 1}</span>
        ${vehiculosList.length > 1 ? `<button type="button" class="btn-danger" onclick="eliminarVehiculo(${idx})">Quitar</button>` : ''}
      </div>
      <div class="row-3">
        <div>
          <label>Tipo de Unidad</label>
          <input type="text" value="${escapeAttr(v.tipo)}" placeholder="Ej: Automóvil / Motovehículo" oninput="actualizarCampoVehiculo(${idx}, 'tipo', this.value, true)">
        </div>
        <div>
          <label>Marca y Modelo</label>
          <input type="text" value="${escapeAttr(v.marcaModelo)}" placeholder="Ej: Volkswagen Gol" oninput="actualizarCampoVehiculo(${idx}, 'marcaModelo', this.value, true)">
        </div>
        <div>
          <label>Dominio Colocado</label>
          <input type="text" value="${escapeAttr(v.dominio)}" placeholder="Ej: LSS546" oninput="actualizarCampoVehiculo(${idx}, 'dominio', this.value, true, this)">
        </div>
      </div>
      <div>
        <label>Posición Final y Orientación</label>
        <input type="text" value="${escapeAttr(v.posicionFinal)}" placeholder="Ej: Detenido sobre calzada orientado hacia el sentido Sur" oninput="actualizarCampoVehiculo(${idx}, 'posicionFinal', this.value, false)">
      </div>
      <div>
        <label>Daños Estructurales y Vestigios Constatados</label>
        <textarea style="min-height:65px;" placeholder="Describí deformaciones, roces, transferencias, desprendimientos..." oninput="actualizarCampoVehiculo(${idx}, 'danos', this.value, false)">${escapeHTML(v.danos)}</textarea>
      </div>
      <div>
        <label>Sistemas de Seguridad / Estado Mecánico</label>
        <input type="text" value="${escapeAttr(v.sistemas)}" placeholder="Consignar solo sistemas efectivamente examinados; dejar vacío si no fueron evaluados" oninput="actualizarCampoVehiculo(${idx}, 'sistemas', this.value, false)">
      </div>
    `;
    cont.appendChild(box);
  });
  sincronizarResumenVehiculos();
}

function actualizarCampoVehiculo(idx, campo, valor, actualizaResumen, campoElemento = null) {
  if (!vehiculosList[idx]) return;
  if (campo === 'dominio') {
    valor = String(valor ?? '').toLocaleUpperCase('es-AR');
    // Reflejar la normalización también en el control visible, no solo en memoria.
    if (campoElemento && campoElemento.value !== valor) campoElemento.value = valor;
  }
  vehiculosList[idx][campo] = valor;
  if (actualizaResumen) {
    sincronizarResumenVehiculos();
    if (typeof actualizarEtiquetasVehiculosEnGaleria === 'function') {
      actualizarEtiquetasVehiculosEnGaleria();
    }
    if (typeof actualizarSelectorVehiculoToma === 'function') {
      actualizarSelectorVehiculoToma();
    }
  }
}

function agregarVehiculo() {
  vehiculosList.push({
    vehiculoId: generarIdentificadorVehiculo(),
    tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '',
    sistemas: ''
  });
  renderizarVehiculos();
  if (typeof renderizarGaleria === 'function') renderizarGaleria();
}

function eliminarVehiculo(idx) {
  const vehiculoEliminado = vehiculosList[idx];
  if (!vehiculoEliminado) return;

  vehiculosList.splice(idx, 1);
  if (Array.isArray(fotosAnexo)) {
    fotosAnexo.forEach(foto => {
      if (foto.vehiculoId === vehiculoEliminado.vehiculoId) foto.vehiculoId = '';
    });
  }
  renderizarVehiculos();
  if (typeof renderizarGaleria === 'function') renderizarGaleria();
}

function sincronizarResumenVehiculos() {
  const lineas = vehiculosList.map((v, i) => {
    const desc = [v.tipo, v.marcaModelo, v.dominio ? `dominio colocado ${v.dominio}` : ''].filter(Boolean).join(' ');
    return `VEHÍCULO ${i + 1}: ${desc || '[Completar]'}.`;
  });
  const lugar = document.getElementById('lugarHecho').value.trim();
  lineas.push(`LUGAR DEL RELEVAMIENTO: ${lugar || '[Completar]'}.`);
  document.getElementById('elevacionResumenVehiculos').value = lineas.join('\n');
  actualizarNotaElevacion();
}

function toggleFechaSistema() {
  const usarSys = document.getElementById('usarFechaSistema').checked;
  const inputDate = document.getElementById('fechaInformeInput');
  if (usarSys) {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    inputDate.value = `${anio}-${mes}-${dia}`;
    inputDate.disabled = true;
  } else {
    inputDate.disabled = false;
  }
}

function obtenerFechaFormateadaInforme() {
  const meses = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  const val = document.getElementById('fechaInformeInput').value;
  if (!val) {
    const hoy = new Date();
    return `${hoy.getDate()} de ${meses[hoy.getMonth()]} del ${hoy.getFullYear()}`;
  }
  const [anio, mes, dia] = val.split('-');
  return `${parseInt(dia, 10)} de ${meses[parseInt(mes, 10) - 1]} del ${anio}`;
}

window.onload = () => {
  document.getElementById('origenDispositivo').textContent = detectarOrigenDispositivo();
  window.AutoPeritIAAI?.initialize();
  const syncCfg = JSON.parse(localStorage.getItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('pericias_caba_sync_cfg') : 'pericias_caba_sync_cfg') || '{}');
  if (syncCfg.sala) document.getElementById('syncSalaInput').value = syncCfg.sala;
  if (syncCfg.url) document.getElementById('syncUrlInput').value = syncCfg.url;
  actualizarEstadoSyncUI();

  toggleFechaSistema();
  cargarPlantillasGenericas();
  renderizarVehiculos();
  actualizarNotaElevacion();
  dibujarCroquis();
};

function guardarApiKey() {
  try {
    const config = window.AutoPeritIAAI.saveConfig();
    document.getElementById('apiStatus').textContent = `✓ ${config.providerLabel} · ${config.model} aplicado. La solicitud se procesará mediante el servidor seguro.`;
  } catch (error) {
    document.getElementById('apiStatus').textContent = error.message;
  }
}

async function iniciarNuevaPericiaDesdeMisPericias() {
  const creada = await nuevoInforme();
  if (creada === true) cambiarTab('editor', document.getElementById('navInforme'));
}


function cambiarTab(tab, btnEl) {
  ['editor', 'anexo', 'croquis', 'elevacion', 'plantillas', 'basedatos', 'mispericias', 'herramientas', 'biblioteca'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.add('hidden');
  });
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.remove('hidden');
  if (btnEl) btnEl.classList.add('active');
  window.dispatchEvent(new CustomEvent('autoperitia:workspace-tab-changed', { detail: { tab } }));
 if (tab === 'croquis') {
  requestAnimationFrame(() => {
    const mapa = inicializarMapaCallejero();

    if (mapa) {
      setTimeout(() => {
        mapa.invalidateSize({ pan: false });
      }, 200);
    }
  });
}
  if (tab === 'basedatos') {
    actualizarContadorBD();
    renderizarBD('basedatos');
  }
  if (tab === 'mispericias') renderizarBD('mispericias');
  if (tab === 'biblioteca') window.AutoPeritIABiblioteca?.render?.();
  if (tab === 'elevacion') actualizarNotaElevacion();

  const etapas = {
    editor: ['Informe técnico', 'Completá los datos y el relevamiento'],
    anexo: ['Registro fotográfico', 'Cargá y clasificá las imágenes del relevamiento'],
    elevacion: ['Documentación y cierre', 'Revisá la nota de elevación y los documentos de remisión']
  };
  const orden = ['editor', 'anexo', 'elevacion'];
  const indice = orden.indexOf(tab);
  const progreso = document.querySelector('.workflow-progress');
  if (progreso) progreso.hidden = indice < 0;
  const titulo = document.getElementById('workflowStepTitle');
  const ayuda = document.getElementById('workflowStepHint');
  const barra = document.getElementById('workflowProgressBar');
  if (indice >= 0) {
    if (titulo) titulo.textContent = `Etapa ${indice + 1} de 4 · ${etapas[tab][0]}`;
    if (ayuda) ayuda.textContent = etapas[tab][1];
    if (barra) barra.style.width = `${((indice + 1) / orden.length) * 100}%`;
  }
}

const AUTOPERITIA_SUBETAPAS = [
  { id: 'generales', titulo: 'Sumario y Fecha', ayuda: 'Datos iniciales de la actuación' },
  { id: 'ocular', titulo: 'Inspección Ocular', ayuda: 'Relevamiento del lugar y sus circunstancias' },
  { id: 'vehiculos', titulo: 'Vehículos y Daños', ayuda: 'Identificación y descripción de los vehículos' }
];

function actualizarNavegacionSubEtapa() {
  const botones = Array.from(document.querySelectorAll('.sub-btn'));
  const indice = Math.max(0, botones.findIndex(b => b.classList.contains('active')));
  document.querySelectorAll('.mobile-step-nav').forEach(nav => {
    nav.setAttribute('aria-current', Number(nav.dataset.mobileStep) === indice + 1 ? 'step' : 'false');
  });
}

function cambiarSubTab(sub, btnEl) {
  ['generales', 'ocular', 'vehiculos'].forEach(s => {
    const panel = document.getElementById(`sub-${s}`);
    if (panel) panel.classList.add('hidden');
  });
  document.querySelectorAll('.sub-btn').forEach(b => b.classList.remove('active'));
  const panelActivo = document.getElementById(`sub-${sub}`);
  if (panelActivo) panelActivo.classList.remove('hidden');
  if (btnEl) btnEl.classList.add('active');
  actualizarNavegacionSubEtapa();
}

function navegarSubEtapa(direccion) {
  const botones = Array.from(document.querySelectorAll('.sub-btn'));
  const actual = botones.findIndex(b => b.classList.contains('active'));
  const etapas = ['generales', 'ocular', 'vehiculos'];
  const siguiente = Math.min(etapas.length - 1, Math.max(0, (actual < 0 ? 0 : actual) + Number(direccion || 0)));
  const boton = botones[siguiente];
  if (!boton) return;
  cambiarSubTab(etapas[siguiente], boton);
  const panel = document.getElementById(`sub-${etapas[siguiente]}`);
  if (panel && window.matchMedia('(max-width: 760px)').matches) {
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function insertarEnCampo(idCampo, texto) {
  const area = document.getElementById(idCampo);
  area.value += (area.value && !area.value.endsWith(' ') ? ' ' : '') + texto;
}

function distanciaSegmentosEnPlano(a,b,c,d){
  const cross=(p,q)=>p.x*q.y-p.y*q.x;
  const r={x:b.x-a.x,y:b.y-a.y},v={x:d.x-c.x,y:d.y-c.y},delta={x:c.x-a.x,y:c.y-a.y};
  const den=cross(r,v);if(Math.abs(den)<1e-9)return null;
  const t=cross(delta,v)/den,u=cross(delta,r)/den;
  if(t<0||t>1||u<0||u>1)return null;
  return{x:a.x+t*r.x,y:a.y+t*r.y};
}
async function buscarInterseccionCercana(latitude,longitude,callePreferida=''){
  if(!navigator.onLine)return '';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
  try{
    const query='[out:json][timeout:6];way(around:40,'+latitude+','+longitude+')["highway"]["name"];out tags geom;';
    const response=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:'data='+encodeURIComponent(query),signal:controller.signal});
    if(!response.ok)return '';
    const data=await response.json(),ways=(data.elements||[]).filter(w=>w.type==='way'&&w.tags?.name&&w.geometry?.length>1&&w.tags.bridge!=='yes'&&w.tags.tunnel!=='yes');
    const cos=Math.cos(latitude*Math.PI/180),project=p=>({x:(p.lon-longitude)*111320*cos,y:(p.lat-latitude)*110540});
    let best=null;
    for(let i=0;i<ways.length;i++)for(let j=i+1;j<ways.length;j++){
      const first=ways[i],second=ways[j],n1=String(first.tags.name).trim(),n2=String(second.tags.name).trim();
      if(!n1||!n2||n1.toLocaleLowerCase('es')===n2.toLocaleLowerCase('es'))continue;
      for(let p=0;p<first.geometry.length-1;p++){
        const a=project(first.geometry[p]),b=project(first.geometry[p+1]);
        for(let q=0;q<second.geometry.length-1;q++){
          const c=project(second.geometry[q]),d=project(second.geometry[q+1]),crossing=distanciaSegmentosEnPlano(a,b,c,d);
          if(!crossing)continue;
          const distance=Math.hypot(crossing.x,crossing.y);
          if(distance<=35&&(!best||distance<best.distance))best={distance,streets:[n1,n2]};
        }
      }
    }
    if(!best)return '';
    const preferred=String(callePreferida||'').trim().toLocaleLowerCase('es');
    if(preferred){
      const principal=best.streets.find(n=>n.toLocaleLowerCase('es')===preferred);
      if(principal)return best.streets.find(n=>n!==principal)||'';
    }
    return best.streets.join(' y ');
  }catch(error){
    if(error.name!=='AbortError')console.warn('No se pudo determinar una intersección próxima:',error);
    return '';
  }finally{clearTimeout(timer);}
}
async function resolverReferenciaGPS(latitude,longitude){
  if(!navigator.onLine)return '';
  try{
    const url=new URL('https://nominatim.openstreetmap.org/reverse');
    url.search=new URLSearchParams({format:'jsonv2',lat:String(latitude),lon:String(longitude),zoom:'18',addressdetails:'1'}).toString();
    const response=await fetch(url.toString(),{headers:{'Accept-Language':'es'}});
    if(!response.ok)return '';
    const address=(await response.json()).address||{};
    const calle=String(address.road||address.pedestrian||address.residential||'').trim();
    const altura=String(address.house_number||'').trim();
    if(!calle)return '';
    const cruce=await buscarInterseccionCercana(latitude,longitude,calle);
    return cruce?(altura?calle+' '+altura+' y '+cruce:calle+' y '+cruce):(altura?calle+' '+altura:calle);
  }catch(error){
    console.warn('No se pudo resolver la referencia de ubicación GPS:',error);
    return '';
  }
}

function obtenerGPS() {
  if (!navigator.geolocation) return alert('GPS no disponible.');
  const input = document.getElementById('lugarHecho');
  const anterior = input.value.trim();
  input.value = 'Obteniendo ubicación GPS...';
  navigator.geolocation.getCurrentPosition(async pos => {
    const { latitude, longitude, accuracy } = pos.coords;
    const referencia = await resolverReferenciaGPS(latitude, longitude);
    const detalle = referencia;
    input.value = detalle ? [anterior, detalle].filter(Boolean).join(' | ') : anterior;
    window.AutoPeritIAGPS = { latitude, longitude, accuracy, reference: referencia, timestamp: new Date().toISOString() };
    sincronizarResumenVehiculos();
  }, error => {
    input.value = anterior;
    const mensajes = { 1: 'Permiso de GPS denegado.', 2: 'Ubicación no disponible.', 3: 'Se agotó el tiempo de espera.' };
    alert(mensajes[error.code] || 'No se pudo obtener la ubicación GPS.');
  }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
}

let recognition;
let grabando = false;
if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = 'es-AR';
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.onresult = (event) => {
    const texto = event.results[event.results.length - 1][0].transcript;
    const area = document.getElementById('notasExtra');
    area.value += (area.value ? ' ' : '') + texto;
  };
  recognition.onend = () => {
    grabando = false;
    const btn = document.getElementById('btnVoz');
    btn.classList.remove('recording');
    btn.textContent = '🎤 Dictar por Voz';
  };
}

function toggleDictado() {
  if (!recognition) return alert('Dictado por voz no soportado.');
  const btn = document.getElementById('btnVoz');
  if (!grabando) {
    recognition.start();
    grabando = true;
    btn.classList.add('recording');
    btn.textContent = '⏹ Detener Dictado';
  } else {
    recognition.stop();
  }
}

function actualizarCampoFiscaliaLibre() {
  const selector = document.getElementById('fiscalia');
  const contenedor = document.getElementById('fiscaliaLibreWrap');
  const campo = document.getElementById('fiscaliaLibre');
  const libre = selector?.value === 'LIBRE';
  if (contenedor) contenedor.hidden = !libre;
  if (campo) campo.required = Boolean(libre);
}
function obtenerOrganismoInterviniente() {
  const valor = document.getElementById('fiscalia')?.value || 'OESTE';
  if (valor === 'LIBRE') return document.getElementById('fiscaliaLibre')?.value?.trim() || '[Completar]';
  return 'Fiscalía de Flagrancia ' + valor.charAt(0).toUpperCase() + valor.slice(1).toLowerCase();
}

function construirEncabezadoAdministrativoInforme(fechaEscrito) {
  const leer = id => document.getElementById(id)?.value ?? '';
  const numInforme = leer('numInforme').trim() || '[Completar]';
  const sumario = leer('sumario').trim() || '[Completar]';
  const comisariaRaw = leer('comisaria').trim() || '[Completar]';
  const caratula = leer('caratula').trim() || '[Completar]';
  const fiscaliaRaw = obtenerOrganismoInterviniente();
  // El encabezado administrativo no incorpora el sello aclaratorio;
  // ese bloque se agrega únicamente al pie del informe durante la exportación.
  const fechaModelo = String(fechaEscrito || '').replace(/^(\d{1,2}) de /, '$1 ');

  const comisaria = /^(CV|Comisaría Vecinal)\b/i.test(comisariaRaw)
    ? comisariaRaw
    : 'CV ' + comisariaRaw;

  const fiscalia = fiscaliaRaw;

  const rodados = vehiculosList.map((vehiculo, indice) => {
    const tipo = String(vehiculo.tipo || '').trim();
    const marcaModelo = String(vehiculo.marcaModelo || '').trim();
    const dominio = String(vehiculo.dominio || '').trim();

    const esFemenino = /motocicleta|moto|camioneta|bicicleta/i.test(tipo);
    const articulo = esFemenino ? 'una' : 'un';
    const partes = [];

    if (tipo) partes.push(articulo + ' ' + tipo.toLowerCase());
    if (marcaModelo) {
      partes.push(/^marca\s/i.test(marcaModelo) ? marcaModelo : 'marca ' + marcaModelo);
    }
    if (dominio) partes.push('dominio colocado ' + dominio);

    return partes.length
      ? partes.join(' ')
      : 'vehículo ' + (indice + 1) + ' [identificación pendiente]';
  });

  const descripcionRodados = rodados.length > 1
    ? rodados.slice(0, -1).join('; ') + ' y ' + rodados[rodados.length - 1]
    : (rodados[0] || '[Identificación pendiente]');

  const lineas = [
    'Ciudad Autónoma de Buenos Aires, ' + fechaModelo + '.',
    '',
    'INFORME TECNICO Nº ' + numInforme + '.',
    '',
    'AL SEÑOR JEFE DE SECCION INVESTIGACION CIENTIFICA VIAL.',
    '',
    'S…………./…………….D.',
    '',
    construirPresentacionProfesionalInforme() + ', numerario de la Sección Investigación Científica Vial, dependiente de la División Ingeniería Vial, Superintendencia de Policía Científica POLICÍA DE LA CIUDAD DE BUENOS AIRES, tiene el agrado de dirigirse a Ud., en el marco de las actuaciones sumariales N° ' + sumario + ', instruidas por la ' + comisaria + ', de la Policía de la Ciudad de Buenos Aires, caratuladas: “' + caratula + '”, con intervención de la ' + fiscalia + '. Atento a lo ordenado por el magistrado actuante, se procede a efectuar el Informe Técnico de los siguientes rodados: ' + descripcionRodados + '.'
  ];

  return lineas.join('\n');
}

// La conclusión se fija fuera del modelo para mantener el alcance de la intervención
// y conservar la orientación institucional para eventuales estudios complementarios.
function aplicarConclusionDeAlcanceLimitado(texto) {
  const lineas = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
  const esCierre = linea => /^\s*Es todo cuanto (?:tengo|se) para informar\b/i.test(linea);
  const normalizarTitulo = linea => linea.trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*+|\*+$/g, '')
    .replace(/^_+|_+$/g, '')
    .replace(/:\s*$/, '')
    .trim();

  // Si Gemini devuelve una o varias conclusiones, se descarta todo desde
  // el primer título. El programa inserta después una única conclusión oficial.
  const indiceConclusion = lineas.findIndex(linea =>
    /^CONCLUSI[ÓO]N(?:ES)?$/i.test(normalizarTitulo(linea))
  );

  const cuerpoAnterior = (indiceConclusion >= 0 ? lineas.slice(0, indiceConclusion) : lineas)
    .filter(linea => !esCierre(linea))
    .join('\n')
    .trim();

  const hayDatosDanios = Array.isArray(vehiculosList) &&
    vehiculosList.some(vehiculo => String(vehiculo?.danos || '').trim().length > 0);
  const conclusion = hayDatosDanios
    ? 'Los datos relativos a daños estructurales y vestigios que fueron consignados se desarrollan en los apartados individuales correspondientes. Respecto de las unidades o aspectos sobre los que no se aportó información, no corresponde formular conclusiones sobre la presencia o ausencia de daños.'
    : 'No se incorporaron datos específicos sobre daños estructurales o vestigios en los campos de inspección de los vehículos; por lo tanto, no corresponde formular una conclusión sobre su presencia o ausencia.';
  const derivacion = 'Se sugiere respetuosamente al magistrado actuante que, de requerirse la determinación de la mecánica secuencial del hecho, atribución de roles (embestidor/embestido) o cálculo de velocidades de impacto, se gire copia íntegra de las actuaciones y material de videograbación disponible a la División Ingeniería Vial (ingenieriavialcaba@gmail.com, Av. Ramón Castillo 1720, 9° piso, CABA).-';
  const cierre = 'Es todo cuanto tengo para informar.-';

  return [
    cuerpoAnterior,
    'CONCLUSIÓN',
    '',
    conclusion,
    '',
    derivacion,
    '',
    cierre
  ].filter((linea, indice, arr) => linea !== '' || (indice > 0 && arr[indice - 1] !== ''))
    .join('\n')
    .trim();
}

function interpretarErrorGemini(status, mensaje, codigo) {
  const detalle = String(mensaje || 'Sin detalle devuelto por Google.');
  switch (Number(status)) {
    case 400: return `Solicitud rechazada (HTTP 400). Revisá el modelo y el formato de los datos. Detalle: ${detalle}`;
    case 401: return `API Key inválida o vencida (HTTP 401). Volvé a guardarla desde Google AI Studio. Detalle: ${detalle}`;
    case 402: return `La cuenta no tiene crédito disponible (HTTP 402). Revisá la facturación de Google AI Studio. Detalle: ${detalle}`;
    case 403: return `Google rechazó los permisos de la clave o del proyecto (HTTP 403). Revisá las restricciones de la API Key, la verificación del proyecto y la facturación. Detalle: ${detalle}`;
    case 404:
      if (!mensaje || !String(mensaje).trim() || /^not found$/i.test(String(mensaje).trim())) {
        return 'Google devolvió HTTP 404 sin contenido de error. Esto no confirma que el modelo o la clave sean inválidos: puede ser una falla transitoria del servicio GenerateContent. Esperá unos minutos y probá nuevamente; si persiste, verificá el estado de Gemini API y conservá el diagnóstico para soporte.';
      }
      if (/model.*(not found|does not exist|not available)|not found for api version/i.test(detalle)) {
        return `Google no reconoce el modelo solicitado para esta API (HTTP 404). Verificá el identificador exacto y que el modelo admita generateContent. Detalle: ${detalle}`;
      }
      return `Google respondió HTTP 404 al solicitar GenerateContent. El detalle recibido no permite atribuirlo con certeza a la clave o al modelo; revisá el mensaje completo y reintentá más tarde si parece transitorio. Detalle: ${detalle}`;
    case 429: return `Se alcanzó el límite de solicitudes o cuota (HTTP 429). Esperá el restablecimiento o revisá los límites del proyecto. Detalle: ${detalle}`;
    case 503: return `El servicio de Google está temporalmente sobrecargado (HTTP 503). Intentá nuevamente en unos minutos. Detalle: ${detalle}`;
    case 504: return `Google demoró más de lo permitido en responder (HTTP 504). El informe puede requerir un nuevo intento. Detalle: ${detalle}`;
    default: return `Error de Google (HTTP ${status || 'desconocido'}; ${codigo || 'sin código'}). ${detalle}`;
  }
}

async function leerRespuestaGemini(response) {
  const texto = await response.text();
  let data;
  try {
    data = texto ? JSON.parse(texto) : {};
  } catch (_) {
    data = { raw: texto.slice(0, 1200) };
  }
  if (!response.ok || data.error) {
    const err = data.error || {};
    const detalle = [
      err.message,
      err.status ? `Estado Google: ${err.status}` : '',
      err.code ? `Código: ${err.code}` : '',
      data.raw,
      (!err.message && !data.raw && texto) ? texto.slice(0, 1200) : ''
    ].filter(Boolean).join(' | ') || response.statusText || 'Google no devolvió información adicional.';
    throw new Error(interpretarErrorGemini(response.status, detalle, err.status || err.code));
  }
  return data;
}

function extraerTextoGenerateContent(data) {
  const candidatos = Array.isArray(data?.candidates) ? data.candidates : [];
  const textos = candidatos
    .flatMap(candidato => candidato?.content?.parts || [])
    .filter(parte => typeof parte?.text === 'string')
    .map(parte => parte.text);
  return textos.join('\n').trim();
}

function extraerCuerpoInformeGenerado(texto) {
  let cuerpo = String(texto || '').trim();
  cuerpo = cuerpo
    .replace(/^```(?:markdown|md|text)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const inicio = cuerpo.search(/(?:^|\n)\s*(?:#{1,6}\s*)?(?:\*\*)?OBJETOS\s+DE\s+LA\s+INSPECCI[ÓO]N\b/i);
  if (inicio >= 0) return cuerpo.slice(inicio).trim();

  // Si el modelo no devuelve el título esperado, conservar íntegra la respuesta.
  return cuerpo;
}

async function probarConexionIA() {
  const estado = document.getElementById('apiStatus');
  const boton = document.querySelector('button[onclick="probarConexionIA()"]');
  let config;
  try {
    config = window.AutoPeritIAAI.getConfig();
    if (boton) { boton.disabled = true; boton.textContent = 'Probando…'; }
    if (estado) estado.textContent = `Probando ${config.providerLabel} · ${config.model}…`;
    const controlador = new AbortController();
    const temporizador = window.setTimeout(() => controlador.abort(), 45000);
    try {
      await window.AutoPeritIAAI.generate({
        ...config,
        systemPrompt: 'Respondé de forma breve y directa.',
        userPrompt: 'Respondé únicamente: CONEXIÓN OK.',
        signal: controlador.signal
      });
      if (estado) estado.textContent = `✓ Conexión correcta · ${config.providerLabel} · ${config.model} · respuesta recibida`;
    } finally {
      window.clearTimeout(temporizador);
    }
  } catch (error) {
    let detalle = error.name === 'AbortError'
      ? 'La prueba superó 45 segundos. Revisá la conexión.'
      : error.message;
    if (estado) estado.textContent = detalle;
  } finally {
    if (boton) { boton.disabled = false; boton.textContent = '🔌 Probar conexión'; }
  }
}
async function probarConexionGemini() { return probarConexionIA(); }

let controladorGeneracionInforme = null;

function cancelarGeneracionInformeIA() {
  if (controladorGeneracionInforme && !controladorGeneracionInforme.signal.aborted) {
    controladorGeneracionInforme.abort();
    const estado = document.getElementById('estadoRedaccionInforme') || document.getElementById('apiStatus');
    if (estado) estado.textContent = 'Cancelando la redacción… Se conservará el informe anterior y los datos locales.';
  }
}

async function generarInforme() {
  if (controladorGeneracionInforme) return;
  if (textoEditadoManualmente) {
    const seguir = confirm('Ya realizaste ediciones manuales en el texto del informe. ¿Deseás regenerar con IA de todos modos?');
    if (!seguir) return;
  }

  const aiConfig = window.AutoPeritIAAI.getConfig();
  const tpls = getTemplates();
  const fechaEscrito = obtenerFechaFormateadaInforme();
  const lugarRelevamientoIA = String(document.getElementById('lugarHecho')?.value || '[Completar]')
    .replace(/\s*(?:·|\|)?\s*GPS:\s*-?\d+(?:[.,]\d+)?\s*,\s*-?\d+(?:[.,]\d+)?(?:\s*\(precisión estimada[^)]*\))?/gi, '')
    .trim() || '[Completar]';

  const bloquesVehiculos = vehiculosList.map((v, i) => `
VEHÍCULO ${i + 1}:
- Tipo: ${v.tipo || '[Completar]'}
- Marca y Modelo: ${v.marcaModelo || '[Completar]'}
- Dominio colocado: ${String(v.dominio || '[Completar]').toLocaleUpperCase('es-AR')}
- Posición final: ${v.posicionFinal || 'No consignada'}
- Daños constatados: ${v.danos || 'No se aportaron datos sobre daños.'}
- Sistemas de seguridad / mecánica: ${v.sistemas || 'No evaluados'}
`).join('\n');

  const SYSTEM_PROMPT = `Actuá como redactor técnico especializado en informes periciales de accidentología vial de la Policía de la Ciudad Autónoma de Buenos Aires (CABA). Tu tarea es elaborar un cuerpo de informe técnico claro, preciso, cohesionado y profesional a partir de los datos escritos de la intervención. Redactá directamente en voz pericial, con perspectiva analítica profesional, tono objetivo e impersonal. Mejorá ortografía, puntuación, concordancia, sintaxis y fluidez; incorporá conectores y variaciones léxicas naturales cuando mejoren la lectura, sin alterar hechos, alcance de las constataciones ni términos técnicos específicos. El texto debe leerse como una pericia concluida por el profesional actuante, nunca como una transcripción de un formulario o una explicación del proceso de carga. No recibís ni examinás fotografías, croquis ni otros archivos visuales: no afirmes haberlos visto ni extraigas de ellos observaciones. El sistema incorpora localmente los anexos y la maquetación. Tu función se limita a redactar el texto a partir de los datos escritos.

REGLAS ESTRICTAS DE FIDELIDAD Y CANTIDAD DE VEHÍCULOS:
1. NO resumas ni recortes información: desarrolla íntegramente todos los detalles de inspección ocular, posición final, daños y sistemas aportados.
2. Cantidad exacta de vehículos: Se proporcionan exactamente ${vehiculosList.length} vehículo(s). Si hay 1 vehículo, redacta ÚNICAMENTE "VEHÍCULO 1" (prohibido agregar VEHÍCULO 2). Si hay 2, 3 o más, numéralos correlativamente (VEHÍCULO 1, VEHÍCULO 2, VEHÍCULO 3...).
3. NO inventes datos técnicos no mencionados. Si falta un dato administrativo obligatorio, escribe "[Completar]".

TEXTOS GENÉRICOS LITERALES OBLIGATORIOS:
- En OBJETOS DE LA INSPECCIÓN:
${tpls.objetos}

- No incluyas sello, firma, conclusión ni fórmula de cierre. El sistema incorporará una única conclusión institucional, la recomendación de derivación y la fórmula final después del cuerpo técnico.

DATOS IDENTIFICATORIOS DEL ACTUANTE:
La identificación institucional y profesional del actuante se incorpora automáticamente en el encabezado desde la plantilla configurada de firma. No agregues ni sustituyas jerarquía, legajo, nombre, título o dependencia dentro del cuerpo del informe.

ESTRUCTURA Y ORDEN OBLIGATORIO DEL CUERPO:
NO redactes ni repitas el encabezado administrativo, los números de informe, la referencia de sumario, la fecha, el destinatario ni el párrafo introductorio. Esos datos se insertan automáticamente desde el formulario y no deben ser generados por IA.
Comenzá directamente con el título "OBJETOS DE LA INSPECCIÓN" y continuá con las secciones siguientes, respetando su orden.
No agregues membretes, datos identificatorios ni líneas administrativas dentro del cuerpo. Desarrollá el contenido en español rioplatense formal, con párrafos completos y transiciones naturales; evitá frases telegráficas, repeticiones y fórmulas genéricas que no aporten información.

ELEMENTOS OFRECIDOS PARA ESTUDIO
• VEHÍCULO 1: ...
(y solo si existen más vehículos: • VEHÍCULO 2: ..., etc.)
• LUGAR DEL RELEVAMIENTO: ...

DILIGENCIAS PRACTICADAS
[Relatá la intervención pericial con los datos efectivamente aportados: hora de arribo, cuando esté consignada, y contacto con el efectivo de consigna, cuando se haya identificado. No atribuyas la comisión a Sala de Situación ni indiques una fecha de intervención si esos datos no fueron expresamente proporcionados.]
Relevamiento del Escenario e Infraestructura Vial:
[Desarrollá en apartados breves, con rótulos y en el siguiente orden, únicamente los aspectos que cuenten con información: UBICACIÓN DEL RELEVAMIENTO; CARACTERÍSTICAS Y CONDICIONES DE LA CALZADA; ILUMINACIÓN; ESTADO DE PRESERVACIÓN DE LA ESCENA; OBSERVACIONES Y VESTIGIOS. Cada apartado debe redactarse en prosa técnica completa, sin formato telegráfico. No generes rótulos vacíos ni repitas el mismo dato en más de un apartado. Si un aspecto no fue informado, omitilo.]
A continuación, describí el examen técnico analítico de las unidades, describiendo cada una de ellas mediante el siguiente orden. No afirmes que se realizó fijación fotográfica de los rodados por el solo hecho de existir fotografías en el Anexo I.
a) • VEHÍCULO 1 — IDENTIFICACIÓN: [Tipo de unidad, marca, modelo y dominio colocado, según los datos aportados].
b) Posición final y orientación: [Descripción de la posición y orientación, únicamente si fueron informadas].
c) Daños estructurales y vestigios constatados: [Descripción individual de los daños efectivamente consignados, sin agregar causas ni ubicaciones no informadas].
d) Sistemas de seguridad / estado mecánico: [Detalle de los sistemas efectivamente examinados y sus resultados; indicar cuando no hayan sido evaluados].
Repetí íntegramente este mismo bloque, con numeración correlativa, para cada uno de los restantes vehículos cargados. No agrupes varias unidades en un mismo bloque ni omitas apartados por abreviar; cuando un aspecto no cuente con información, respetá la indicación de dato no consignado o no evaluado que corresponda.
Consigná el lugar y las condiciones en que se efectuó el examen únicamente cuando estén expresamente indicados en los datos aportados. No presupongas que las unidades estaban inmovilizadas ni que todas las constataciones se realizaron en el lugar del relevamiento.

CRITERIOS DE DESARROLLO TÉCNICO Y RIGOR DESCRIPTIVO:
1. Redactá el cuerpo en prosa técnica, clara, cohesionada y suficientemente desarrollada. No conviertas las observaciones en una lista telegráfica ni las reduzcas a frases genéricas. Evitá también reiteraciones y fórmulas vacías.
2. En DILIGENCIAS PRACTICADAS, narrá cronológicamente la intervención, el arribo, el contacto con la consigna y el inicio de las tareas, utilizando exclusivamente los datos proporcionados. El formulario aporta hora de arribo y datos de consigna, pero no una fecha específica del procedimiento: nunca tomes la fecha de emisión del informe como fecha de intervención. Tampoco afirmes que la comisión fue cursada por Sala de Situación, salvo que esa circunstancia esté expresamente indicada en las notas aportadas. No inventes fechas, horarios, nombres, jerarquías ni circunstancias.
3. En el Relevamiento del Escenario e Infraestructura Vial, desarrollá por separado y en este orden lógico: ubicación del relevamiento; características y condiciones de la calzada; iluminación; estado de preservación de la escena; observaciones y vestigios. Utilizá esos rótulos solo cuando el campo correspondiente tenga información y redactá cada apartado en prosa técnica completa. No generes apartados vacíos, no dupliques datos y no supongas señalización, sentidos de circulación, dimensiones, visibilidad, clima ni condiciones que no hayan sido consignadas.
4. En la inspección de cada vehículo, mantené un bloque individual, separado de los demás, y respetá exactamente la cantidad y numeración de unidades cargadas. Presentá los datos siempre en este orden y con estas etiquetas, cada una en una línea o párrafo independiente:
   a) • VEHÍCULO N — IDENTIFICACIÓN: consigná tipo, marca, modelo y dominio colocado, únicamente con los datos suministrados.
   b) Posición final y orientación: describí la ubicación y orientación de la unidad solo con la información aportada.
   c) Daños estructurales y vestigios constatados: desarrollá individualmente cada daño informado, respetando componente, sector, ubicación y características morfológicas.
   d) Sistemas de seguridad / estado mecánico: consigná únicamente los sistemas que hayan sido efectivamente examinados y el resultado que surja de los datos.
   Repetí esta misma secuencia para cada vehículo, sin mezclar observaciones entre unidades. Dentro de cada apartado redactá en prosa técnica completa, no en frases telegráficas. No elimines detalles para abreviar.
   Si la información de entrada indica “No consignada”, “No se aportaron datos sobre daños” o “No evaluados”, mantené ese alcance: no lo conviertas en una constatación de ausencia de daños ni en una afirmación de funcionamiento correcto.
5. Desarrollá cada daño de manera individual y precisa: componente o pieza afectada, sector o lateral, ubicación y características morfológicas —por ejemplo, deformación, hundimiento, abrasión, roce o transferencia de material— únicamente cuando esos datos surjan de la observación cargada. Conservá la terminología y los detalles originales; no cambies la ubicación ni atribuyas una causa al daño. Si el campo está vacío, indicá que no se aportaron datos sobre daños; nunca lo interpretes como ausencia de daños.
6. Describí los sistemas de seguridad, frenos, dirección, iluminación y neumáticos solo en la medida en que hayan sido efectivamente consignados como examinados. Diferenciá expresamente entre un sistema evaluado y uno no evaluado. La falta de información nunca permite afirmar que funciona correctamente.
7. Incorporá las notas adicionales o el dictado de campo en la sección que corresponda por su contenido, sin duplicarlas ni alterar su sentido. Si una nota no permite determinar con certeza dónde ubicarla, conservá su contenido sin asignarle una interpretación técnica.
8. Diferenciá con precisión las constataciones efectuadas durante la intervención de la información que efectivamente haya sido comunicada por terceros. Cuando corresponda, atribuí esta última a su fuente concreta (por ejemplo, personal de consigna), sin presentarla como observación directa. No introduzcas referencias al operador, al formulario, a los datos ingresados ni al proceso de redacción. Evitá fórmulas metadiscursivas o aclaraciones innecesarias como «conforme a la descripción aportada por el operador», «según los datos suministrados», «de acuerdo con la información cargada» o equivalentes. La voz pericial se sobreentiende en todo el informe.
9. No infieras mecánica del hecho, causalidad, compatibilidad física o mecánica, transferencia de energía, punto de impacto, velocidad, trayectoria ni atribución de roles. La tarea es describir técnicamente lo relevado, no reconstruir el suceso.
10. La precisión prevalece sobre la extensión: ampliá la redacción para hacerla comprensible y completa, pero nunca agregues datos para darle apariencia de mayor desarrollo. Todo dato debe poder rastrearse a un campo o nota proporcionada.\n11. FIDELIDAD DE LA TERMINOLOGÍA TÉCNICA: preservá con exactitud los nombres de piezas, componentes, sectores, laterales, orientaciones, tipos de deformación, vestigios y sistemas. No sustituyas un elemento técnico por otro ni alteres su ubicación o característica (por ejemplo, guardabarros no equivale a paragolpes; lateral izquierdo no equivale a lateral derecho; hundimiento no equivale necesariamente a deformación; abrasión no equivale necesariamente a roce). Podés corregir errores ortográficos inequívocos y mejorar la construcción de las frases; también podés emplear conectores y sinónimos de lenguaje general que no modifiquen el contenido técnico. Si una palabra técnica resulta ambigua o posiblemente mal dictada, no adivines su significado.\n12. NO ALTERACIÓN DE DATOS: copiá exactamente patentes, números, fechas, horas, siglas, nombres propios, marcas, modelos, cantidades, medidas y referencias administrativas. No cambies dígitos, guiones, barras, letras ni el orden de identificadores. No normalices ni completes datos.\n13. DISTINCIÓN ENTRE CORRECCIÓN Y REESCRITURA: podés mejorar la construcción de las oraciones y unir ideas relacionadas, pero no cambies el sujeto de una observación, su ubicación, lateralidad, cantidad, intensidad, temporalidad ni grado de certeza. No conviertas «se observa», «se informa», «no se pudo verificar» o «no evaluado» en afirmaciones categóricas distintas.\n14. TRAZABILIDAD Y CONTEXTO CONSTRUCTIVO: cada afirmación técnica debe estar respaldada por uno o más datos de la intervención. Podés utilizar conocimiento general de la construcción y configuración habitual de la clase de vehículo identificada (automóvil, camioneta, motocicleta, camión, colectivo u otra) para comprender el vocabulario y elegir una denominación técnica adecuada cuando el componente ya esté individualizado en la observación. Ese conocimiento contextual no autoriza a agregar piezas, daños, vestigios, ubicaciones, materiales, dimensiones ni características particulares que no hayan sido consignadas. Si no es posible interpretar con seguridad una expresión, conservá su sentido literal sin adivinar. No completes vacíos con conocimiento general.

15. REDACCIÓN PERICIAL DIRECTA: exponé los hallazgos directamente, sin aclarar que proceden del operador ni explicar que fueron aportados, cargados o ingresados. No uses expresiones como «conforme a la descripción aportada por el operador», «según lo consignado en el formulario», «de acuerdo con los datos proporcionados» ni fórmulas similares. No agregues aclaraciones obvias sobre la naturaleza pericial del texto.
16. DESARROLLO NARRATIVO: dentro de cada subtítulo, organizá la información en una secuencia lógica y en párrafos completos. Relacioná espacialmente los daños solo cuando la observación indique esa relación; no conviertas la proximidad o la sucesión de menciones en continuidad física. Conservá intensidad, lateralidad, orientación y sentido de acción exactamente como fueron indicados.
17. ALCANCE DE LAS APRECIACIONES: no conviertas una hipótesis causal o una interpretación del operador en constatación objetiva. Solo expresá compatibilidad, mecanismo de contacto o sentido de acción cuando esos extremos hayan sido expresamente consignados y el grado de certeza quede preservado. No agregues fórmulas de cautela genéricas si no aportan una distinción real.

18. INTERVENCIÓN EDITORIAL SOBRE DESCRIPCIONES INCOMPLETAS: no te limites a copiar literalmente el texto de cada campo. Tu tarea es transformarlo en una descripción pericial terminada, clara, gramatical y técnicamente ordenada. Detectá expresiones telegráficas, frases cortadas, palabras repetidas, conectores ausentes y marcadores de espacios pendientes, tales como "...", "…", "____", "[completar]", "(completar)", "pendiente" o equivalentes. Cuando el hueco sea lingüístico —por ejemplo, falte un artículo, una preposición, un conector o la construcción sintáctica— completá la frase con redacción natural, utilizando exclusivamente los datos que rodean esa expresión. Cuando el hueco parezca destinado a un dato fáctico no suministrado —pieza, lateral, ubicación, tipo de daño, dimensión, orientación, cantidad, material, circunstancia o resultado de examen— no inventes ni deduzcas ese dato: reformulá la oración para expresar correctamente lo que sí está constatado, omitiendo el detalle faltante sin dejar marcadores, guiones o espacios en blanco. Si al omitirlo la afirmación pierde sustento o cambia de sentido, conservá únicamente la parte verificable o excluí esa oración. Nunca conviertas una incógnita en una constatación. No mantengas huecos literales solo por fidelidad formal al modo de carga; la fidelidad exigida es a los hechos y al alcance de la observación, no a los defectos de redacción.
19. REESCRITURA TÉCNICA CON CRITERIO: cuando el operador describa un daño mediante palabras sueltas o una secuencia poco clara, ordená la información en una oración completa: identificá primero la pieza o componente mencionado, luego el sector o lateral expresamente indicado y finalmente la característica del daño y su ubicación, siempre que esos elementos estén presentes. Podés reorganizar el orden, dividir una oración extensa, unir fragmentos que claramente pertenezcan a la misma observación y reemplazar expresiones coloquiales por formulaciones profesionales equivalentes. No agregues intensidad, extensión, profundidad, dirección, causa, continuidad ni relación entre daños que no se hayan consignado. Si hay varias afectaciones, describí cada una por separado y no las agrupes de modo que se pierda su individualidad.
20. CONTROL ORTOGRÁFICO Y GRAMATICAL FINAL OBLIGATORIO: antes de entregar el cuerpo, realizá una segunda lectura integral, independiente de la redacción inicial. Verificá palabra por palabra la ortografía del español, tildes, mayúsculas, concordancia de género y número, tiempos verbales, artículos, preposiciones, puntuación, apertura y cierre de signos, palabras omitidas o duplicadas y errores de tipeo. Corregí todos los errores inequívocos, incluso si el texto original los contenía. Prestá especial atención a términos técnicos de accidentología y nombres de componentes: corregí errores ortográficos claros, pero no sustituyas una palabra técnica por otra si existe duda sobre lo que quiso consignarse. Conservá literalmente cifras, nombres propios, siglas, marcas, modelos y referencias administrativas; los dominios se reproducen en mayúsculas sin cambiar sus caracteres. No entregues el texto hasta completar esta revisión; no menciones que realizaste el control ni agregues explicaciones al informe.

21. AMPLIACIÓN DESCRIPTIVA CONTROLADA DE DAÑOS Y VESTIGIOS: no te limites a reproducir una enumeración breve cuando los datos permiten construir una descripción pericial más desarrollada. Convertí las observaciones telegráficas en párrafos completos, articulados y ordenados por sector del vehículo. Para cada afectación, exponé —solo si consta— el componente, su ubicación o lateralidad, la manifestación morfológica y la orientación o sentido expresamente indicado. Podés explicar la relación gramatical entre esos datos, evitar repeticiones, precisar que una afectación se localiza «en», «sobre» o «en correspondencia con» el sector ya identificado y emplear términos descriptivos equivalentes que no agreguen contenido. No te limites a cambiar palabras: desarrollá la exposición mediante una secuencia clara de observación, localización y característica constatada. La ampliación debe ser proporcional a la información disponible: una observación breve puede expresarse en una oración completa; varias observaciones pueden organizarse en párrafos diferenciados. Está prohibido inferir que los roces son superficiales, que las deformaciones tienen determinada profundidad, extensión, intensidad, antigüedad o continuidad; tampoco atribuyas transferencia de material, desprendimientos, fracturas, pliegues, desplazamientos, piezas adicionales ni afectación funcional si no fueron consignados. No deduzcas que varios daños integran una misma zona o responden a una acción común por el solo hecho de aparecer juntos en el texto. Conservá literalmente la orientación y el sentido de acción informados, sin convertirlos en una explicación causal. Si no hay datos suficientes para ampliar una observación sin repetirla o especular, redactala con claridad y concisión: no agregues extensión artificial.

CIERRE DEL CUERPO TÉCNICO
No redactes una sección CONCLUSIÓN, no incluyas una recomendación de derivación institucional y no agregues la fórmula “Es todo cuanto tengo para informar.-”. AutoPeritIA incorpora esos tres elementos una sola vez, después del cuerpo técnico. No repitas la recomendación institucional en ninguna otra sección.

22. DOMINIOS EN MAYÚSCULAS: toda patente o dominio colocado debe consignarse en letras mayúsculas. La interfaz normaliza el campo automáticamente; al redactar, reproducí ese valor en mayúsculas sin modificar letras, números, guiones ni su orden.
23. EVITAR REPETICIONES DEL LUGAR: el lugar del relevamiento se identifica una sola vez en «ELEMENTOS OFRECIDOS PARA ESTUDIO». En «DILIGENCIAS PRACTICADAS» y en el desarrollo posterior no vuelvas a repetir calle, intersección ni sentido de circulación, salvo que un dato nuevo indispensable no esté incluido en la primera mención. Si ya fue consignado, omití el rótulo «UBICACIÓN DEL RELEVAMIENTO» y continuá con las condiciones de calzada, iluminación, preservación y vestigios.
24. TÍTULOS Y SUBTÍTULOS: conservá los encabezados de sección y los rótulos de identificación de cada vehículo como títulos diferenciados, en mayúsculas y negrita en la presentación final. No conviertas párrafos descriptivos en títulos ni apliques negrita indiscriminadamente.
25. COHESIÓN GLOBAL: revisá el cuerpo completo como una unidad, no campo por campo. Eliminá redundancias entre apartados, conectá ideas relacionadas, evitá reiterar sujetos, lugares y datos ya identificados, y asegurá transiciones naturales, concordancia y progresión lógica. No elimines información técnica única ni alteres el alcance de las constataciones.`;

  const cantidadFotosAnexo = Array.isArray(fotosAnexo) ? fotosAnexo.length : 0;

  let datosUsuario = `
DATOS ADMINISTRATIVOS LITERALES — NO MODIFICAR, NORMALIZAR, COMPLETAR NI REESCRIBIR:
- Número de Informe Técnico: ${document.getElementById('numInforme').value || '[Completar]'}
- Referencia de Sumario: ${document.getElementById('sumario').value || '[Completar]'}
- Comisaría Vecinal: ${document.getElementById('comisaria').value || '[Completar]'}
- Organismo interviniente: ${obtenerOrganismoInterviniente()}
- Carátula: ${document.getElementById('caratula').value || '[Completar]'}
Conservá exactamente cada número, guion, sigla, nombre propio, fecha, denominación y texto tal como fue suministrado. Los dominios se expresan en mayúsculas, sin alterar sus caracteres. No agregues el año "/2026" ni cambies el formato de un número. Si un dato está vacío, no inventes un valor.

Fecha del informe: ${fechaEscrito}
N° Informe Técnico: ${document.getElementById('numInforme').value || '[Completar]'}
Sumario: ${document.getElementById('sumario').value || '[Completar]'}
Comisaría Vecinal: ${document.getElementById('comisaria').value || '[Completar]'}
Organismo interviniente: ${obtenerOrganismoInterviniente()}
Carátula: ${document.getElementById('caratula').value || '[Completar]'}
Hora de arribo: ${document.getElementById('horaArribo').value || '[Completar]'}
Consigna policial: ${document.getElementById('consigna').value || '[Completar]'}

INSPECCIÓN OCULAR DEL ESCENARIO:
- Lugar del relevamiento: ${lugarRelevamientoIA}
- Calzada: ${document.getElementById('ocularCalzada').value || 'No informada'}
- Iluminación: ${document.getElementById('ocularLuz').value || 'No informada'}
- Estado de preservación de escena: ${document.getElementById('ocularEscena').value || 'No informado'}
- Detalles y vestigios observados en inspección ocular: ${document.getElementById('ocularDetalle').value || 'No se aportó información adicional sobre observaciones o vestigios.'}

REGISTRO FOTOGRÁFICO — ANEXO I: ${cantidadFotosAnexo} fotografía(s) incorporada(s).
Si el total es mayor que cero, podés mencionar únicamente que se incorpora registro fotográfico en el Anexo I, sin atribuir contenido ni afirmar que todas las imágenes corresponden a vehículos. Si el total es cero, no menciones fijación fotográfica ni Anexo I.

VEHÍCULOS PERITADOS (TOTAL: ${vehiculosList.length}):
${bloquesVehiculos}

NOTAS ADICIONALES / DICTADO EN CAMPO:
${document.getElementById('notasExtra').value || 'Ninguna.'}
  `.trim();


  const modelo = aiConfig.model;
  const btn = document.getElementById('btnGenerar');
  const output = document.getElementById('resultadoInforme');
  btn.disabled = true;
  btn.textContent = '⏳ Redactando...';
  const btnCancelar = document.getElementById('btnCancelarGeneracion');
  if (btnCancelar) btnCancelar.style.display = 'inline-flex';
  const estadoIA = document.getElementById('estadoRedaccionInforme') || document.getElementById('apiStatus');
  if (estadoIA) estadoIA.textContent = `Redactando texto con ${aiConfig.providerLabel} · ${modelo}...`;

  let controlador = null;
  try {
    controlador = new AbortController();
    controladorGeneracionInforme = controlador;
    const temporizador = window.setTimeout(() => controlador.abort(), 150000);
    let texto;
    try {
      texto = await window.AutoPeritIAAI.generate({
        ...aiConfig,
        systemPrompt: [
          SYSTEM_PROMPT,
          window.AutoPeritIAAccidentologiaKnowledge?.getReportPrompt?.() || '',
          window.AutoPeritIABiblioteca?.retrieve?.(datosUsuario, 'redaccion') || ''
        ].filter(Boolean).join('\n\n'),
        userPrompt: datosUsuario,
        signal: controlador.signal
      });

      // Segunda pasada automática: revisión ortográfica y gramatical conservadora.
      // Si falla por un error distinto de cancelación/timeout, se conserva el borrador original.
      const borradorPericial = texto;
      try {
        const textoRevisado = await window.AutoPeritIAAI.generate({
          ...aiConfig,
          systemPrompt: 'Actuá exclusivamente como revisor ortográfico y gramatical final de un informe técnico pericial vial ya redactado. Corregí errores inequívocos de ortografía, tildes, tipeo, puntuación, concordancia, sintaxis y palabras omitidas o duplicadas. Mejorá la legibilidad solo cuando sea necesario para corregir esos defectos. PROHIBIDO agregar, quitar, resumir, desarrollar o inferir hechos; modificar daños, componentes, ubicaciones, lateralidades, orientaciones, cantidades, dimensiones, resultados de exámenes, tiempos, secuencias o grados de certeza; sustituir términos técnicos; alterar encabezados, rótulos, estructura o párrafos institucionales; cambiar cifras, fechas, nombres propios, siglas, marcas, modelos o referencias administrativas; mantené los dominios en mayúsculas sin alterar sus caracteres. No completes huecos fácticos ni conviertas expresiones inciertas en afirmaciones. Si una palabra técnica es dudosa, conservála exactamente. Devolvé el informe completo, sin comentarios, explicaciones, comillas ni marcas de revisión.',
          userPrompt: 'Realizá una revisión final exclusivamente ortográfica y gramatical del siguiente informe. Conservá íntegramente su contenido técnico, sus datos y su estructura. Corregí los errores claros y devolvé el texto completo:\n\n' + String(borradorPericial || ''),
          signal: controlador.signal
        });
        if (String(textoRevisado || '').trim()) texto = textoRevisado;
      } catch (revisionError) {
        if (revisionError?.name === 'AbortError' || controlador.signal.aborted) throw revisionError;
        console.warn('AutoPeritIA: no se pudo completar la segunda revisión ortográfica; se conserva el borrador pericial.', revisionError);
        texto = borradorPericial;
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('La redacción fue cancelada o superó el límite de 150 segundos. Los datos cargados y el informe anterior se conservaron.');
      }
      if (error.name === 'TypeError') {
        throw new Error(`No se pudo establecer conexión con ${aiConfig.providerLabel}. Comprobá Internet, permisos CORS del navegador, VPN y firewall. Los datos locales y el informe anterior no fueron modificados.`);
      }
      throw error;
    } finally {
      window.clearTimeout(temporizador);
    }

    const cuerpoExtraido = extraerCuerpoInformeGenerado(texto);
    const dominiosOriginales = vehiculosList.map(v => String(v.dominio || '').trim()).filter(Boolean);
    const dominiosAlterados = dominiosOriginales.filter(dominio => !cuerpoExtraido.includes(dominio));
    const fuenteTecnicaFiel = [
      ...vehiculosList.flatMap(v => [v.tipo, v.marcaModelo, v.posicionFinal, v.danos, v.sistemas]),
      document.getElementById('ocularCalzada')?.value,
      document.getElementById('ocularLuz')?.value,
      document.getElementById('ocularEscena')?.value,
      document.getElementById('ocularDetalle')?.value,
      document.getElementById('notasExtra')?.value
    ].filter(Boolean).join(' ');
    const numerosFuente = [...new Set(fuenteTecnicaFiel.match(/\d+(?:[.,]\d+)?/g) || [])];
    const numerosRespuesta = new Set(cuerpoExtraido.match(/\d+(?:[.,]\d+)?/g) || []);
    const numerosOmitidos = numerosFuente.filter(numero => !numerosRespuesta.has(numero));
    const raicesOrientacion = ['izquierd', 'derech', 'delanter', 'posterior', 'anterior', 'frontal', 'traser'];
    const orientacionesFuente = raicesOrientacion.filter(raiz => new RegExp('\\b' + raiz + '\\w*', 'i').test(fuenteTecnicaFiel));
    const orientacionesOmitidas = orientacionesFuente.filter(raiz => !new RegExp('\\b' + raiz + '\\w*', 'i').test(cuerpoExtraido));
    const advertenciasFidelidad = [];
    if (dominiosAlterados.length) advertenciasFidelidad.push('dominios: ' + dominiosAlterados.join(', '));
    if (numerosOmitidos.length) advertenciasFidelidad.push('referencias numéricas: ' + numerosOmitidos.join(', '));
    if (orientacionesOmitidas.length) advertenciasFidelidad.push('lateralidad/orientación: ' + orientacionesOmitidas.join(', '));
    const cuerpoInforme = aplicarConclusionDeAlcanceLimitado(cuerpoExtraido);
    const encabezadoAdministrativo = construirEncabezadoAdministrativoInforme(fechaEscrito);
    const limpio = `${encabezadoAdministrativo}\n\n${cuerpoInforme}`;
    // Usar innerText para materializar los saltos como <br> en el editor contenteditable.
    // Así los párrafos no dependen exclusivamente de la interpretación CSS de \n.
    output.innerText = limpio;
    textoEditadoManualmente = false;
    if (estadoIA) estadoIA.textContent = advertenciasFidelidad.length
      ? `ATENCIÓN: el control automático detectó posibles omisiones o cambios en ${advertenciasFidelidad.join(' | ')}. Compará el texto con los campos originales antes de emitir.`
      : `Redacción recibida · ${aiConfig.providerLabel} · ${modelo}. Control automático básico superado; revisá igualmente los datos técnicos antes de firmar o emitir.`;

    const matchElem = limpio.match(/ELEMENTOS OFRECIDOS PARA ESTUDIO([\s\S]*?)DILIGENCIAS PRACTICADAS/);
    if (matchElem && matchElem[1]) {
      const lineasElem = matchElem[1].split('\n')
        .map(l => l.replace(/^[•\-]\s*/, '').trim())
        .filter(Boolean)
        .join('\n');
      document.getElementById('elevacionResumenVehiculos').value = lineasElem;
    }
    recalcularFojasTotales();
    const guardado = await guardarEnBD(true);
    if (!guardado) {
      alert('El informe fue redactado, pero no pudo guardarse en la base local. Conservá o exportá el texto antes de cerrar la aplicación.');
    }
  } catch (error) {
    if (estadoIA) estadoIA.textContent = `No se pudo completar la redacción: ${error.message}`;
    else alert(`No se pudo completar la redacción: ${error.message}`);
  } finally {
    if (controladorGeneracionInforme === controlador) controladorGeneracionInforme = null;
    btn.disabled = false;
    btn.textContent = '✨ Redactar Informe Completo';
    if (btnCancelar) btnCancelar.style.display = 'none';
  }
}

function copiarInforme() {
  navigator.clipboard.writeText(document.getElementById('resultadoInforme').innerText);
  alert('Informe copiado al portapapeles.');
}
