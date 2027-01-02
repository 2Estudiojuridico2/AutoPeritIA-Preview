// ==========================================
// 4. BASE DE DATOS LOCAL (INDEXEDDB) Y SYNC
// ==========================================

let identidadPericiaActual = null;
let numeracionPericiaActual = null;

function generarIdentificadorPericia() {
  const cryptoApi = window.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return 'peritia-' + cryptoApi.randomUUID();
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    return 'peritia-' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }
  return 'peritia-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
}

function obtenerTextoInformePlano(elemento = document.getElementById('resultadoInforme')) {
  if (!elemento) return '';
  const bloques = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT',
    'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3',
    'H4', 'H5', 'H6', 'HEADER', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE',
    'SECTION', 'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR', 'UL'
  ]);

  let texto = '';
  const recorrerHijos = contenedor => {
    const hijos = Array.from(contenedor.childNodes || []);
    hijos.forEach((nodo, indice) => {
      if (nodo.nodeType === 3) {
        texto += nodo.nodeValue || '';
        return;
      }
      if (nodo.nodeType !== 1) return;
      if (nodo.tagName === 'BR') {
        texto += '\n';
        return;
      }

      const esBloque = bloques.has(nodo.tagName);
      if (esBloque && texto && !texto.endsWith('\n')) texto += '\n';
      recorrerHijos(nodo);

      const siguiente = hijos.slice(indice + 1).find(item =>
        item.nodeType === 3 ? Boolean(item.nodeValue) : item.nodeType === 1
      );
      if (esBloque && siguiente && !texto.endsWith('\n')) texto += '\n';
    });
  };

  recorrerHijos(elemento);
  return texto.replace(/\r\n?/g, '\n').replace(/^\n|\n$/g, '');
}

function establecerTextoInformePlano(texto, elemento = document.getElementById('resultadoInforme')) {
  if (!elemento) return;
  elemento.textContent = String(texto ?? '').replace(/\r\n?/g, '\n');
}

function normalizarIdentificadorPericia(valor) {
  return String(valor ?? '')
    .trim()
    .toLocaleUpperCase('es-AR')
    .replace(/\s+/g, ' ');
}

function obtenerAnioNumeracionCOP(registro) {
  if (registro?.anioNumeracionCOP) return String(registro.anioNumeracionCOP);
  const fecha = String(registro?.fechaInformeInput || '').trim();
  const anioFecha = fecha.match(/^(\d{4})-\d{2}-\d{2}$/)?.[1];
  return anioFecha || String(new Date().getFullYear());
}

function obtenerPeriodoNumeracionCOP(registro, anio = obtenerAnioNumeracionCOP(registro)) {
  if (registro?.periodoNumeracionCOP != null && String(registro.periodoNumeracionCOP).trim()) {
    return String(registro.periodoNumeracionCOP).trim();
  }
  try {
    return String(localStorage.getItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('autoperitia_periodo_cop_' + anio) : 'autoperitia_periodo_cop_' + anio) || '1').trim() || '1';
  } catch (_) {
    return '1';
  }
}

function obtenerClaveUnicidadCOP(registro) {
  if (!registro) return null;
  const cop = normalizarIdentificadorPericia(registro.numInforme);
  if (!cop) return null;
  const anio = obtenerAnioNumeracionCOP(registro);
  const periodo = obtenerPeriodoNumeracionCOP(registro, anio);
  return [cop, anio, periodo].join('|');
}

function buscarDuplicadoCOP(registro, existentes) {
  const clave = obtenerClaveUnicidadCOP(registro);
  if (!clave || !Array.isArray(existentes)) return null;
  return existentes.find(item => {
    if (!item || String(item.id) === String(registro.id)) return false;
    // Las copias de conflicto ya existentes se preservan, pero no deben
    // impedir que se edite su registro de origen ni que se revise la copia.
    const copiaDelRegistro = String(item.idConflictoOrigen ?? '') === String(registro.id);
    const origenDelRegistro = String(registro.idConflictoOrigen ?? '') === String(item.id);
    if (copiaDelRegistro || origenDelRegistro) return false;
    return obtenerClaveUnicidadCOP(item) === clave;
  }) || null;
}

function obtenerClaveIdentidadPericia(registro) {
  if (!registro) return null;
  const cop = normalizarIdentificadorPericia(registro.numInforme);
  if (!cop) return null;
  const sumario = normalizarIdentificadorPericia(registro.sumario) || 'N/A';
  const anio = obtenerAnioNumeracionCOP(registro);
  const periodo = obtenerPeriodoNumeracionCOP(registro, anio);
  return [cop, sumario, anio, periodo].join('|');
}

function obtenerClaveNaturalPericia(registro) {
  if (!registro) return null;
  const numero = String(registro.numInforme || '').trim().toLocaleUpperCase('es-AR').replace(/\s+/g, ' ');
  const sumario = String(registro.sumario || '').trim().toLocaleUpperCase('es-AR').replace(/\s+/g, ' ');
  const fecha = String(registro.fechaInformeInput || '').trim();
  const anio = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha.slice(0, 4) : '';
  if (!numero || !sumario || !anio) return null;
  return numero + '|' + sumario + '|' + anio;
}

function obtenerIdentidadLegadaPericia(registro) {
  const clave = obtenerClaveNaturalPericia(registro);
  if (!clave || registro?.id == null) return null;
  return 'legado:' + encodeURIComponent(String(registro.id)) + ':' + encodeURIComponent(clave);
}

function obtenerFirmaPericia(registro) {
  if (typeof registro?._firmaPericiaCompleta === 'string') return registro._firmaPericiaCompleta;
  const campos = [
    'numInforme', 'sumario', 'comisaria', 'fiscalia', 'caratula', 'horaArribo',
    'fechaInformeInput', 'usarFechaSistema', 'consigna', 'lugarHecho',
    'ocularCalzada', 'ocularLuz', 'ocularEscena', 'ocularDetalle',
    'notasExtra', 'elevDia', 'elevMes', 'elevAnio', 'cantFojas',
    'elevacionResumenVehiculos', 'elevacionIncluirFotos', 'elevacionIncluirCroquis',
    'elevacionIncluirOtros', 'elevacionOtrosDetalle', 'textoFinal', 'croquisCondicion', 'croquisCooperacion',
    'croquisActuante', 'croquisOrientacion', 'croquisPapel'
  ].map(campo => String(registro?.[campo] ?? ''));

  const vehiculos = Array.isArray(registro?.vehiculosList)
    ? registro.vehiculosList.map(v => JSON.stringify(v || {}))
    : [];
  const fotos = Array.isArray(registro?.fotos)
    ? registro.fotos.map(f => {
        const data = String(f?.dataUrl || '');
        return [
          String(f?.id ?? ''), String(f?.sectorToma || ''),
          String(f?.vehiculoId || ''), String(f?.epigrafe || ''),
          data.length, data.slice(0, 80), data.slice(-80)
        ];
      })
    : [];
  const croquis = Array.isArray(registro?.croquisElementos)
    ? JSON.stringify(registro.croquisElementos)
    : '';
  const croquisFijado = String(registro?.croquisFijadoDataUrl || '');

  return JSON.stringify([
    campos, vehiculos, fotos, croquis,
    croquisFijado.length, croquisFijado.slice(0, 80), croquisFijado.slice(-80),
    JSON.stringify(registro?.preferenciasCaso || {})
  ]);
}

function mismaIdentidadPericia(a, b) {
  if (!a || !b) return false;
  // Dos períodos explícitos distintos nunca representan la misma pericia,
  // aunque coincidan el número, el sumario y el año.
  const periodoA = String(a.periodoNumeracionCOP ?? '').trim();
  const periodoB = String(b.periodoNumeracionCOP ?? '').trim();
  if (periodoA && periodoB && periodoA !== periodoB) return false;
  const identidadA = String(a.identidadRegistro || '');
  const identidadB = String(b.identidadRegistro || '');
  const claveA = obtenerClaveNaturalPericia(a);
  const claveB = obtenerClaveNaturalPericia(b);
  if (identidadA && identidadB) {
    if (identidadA === identidadB) return true;
    if (identidadA.startsWith('legado:') && identidadB.startsWith('legado:') && claveA && claveA === claveB) return true;
    return false;
  }
  if (claveA && claveB) return claveA === claveB;
  return String(a.id) === String(b.id) && obtenerFirmaPericia(a) === obtenerFirmaPericia(b);
}

function crearCopiaConflictoPericia(registro, idOrigen, firmaOrigen) {
  const nuevoId = generarIdentificadorPericia();
  return {
    ...registro,
    id: nuevoId,
    identidadRegistro: nuevoId,
    idConflictoOrigen: String(idOrigen),
    firmaConflictoOrigen: firmaOrigen || obtenerFirmaPericia(registro),
    estadoSync: 'Conflicto de identidad: copia preservada para revisión'
  };
}

function obtenerPreferenciasCasoActual() {
  const leer = id => document.getElementById(id);
  const porPagina = leer('fotosPorPagina')?.value || '6';
  const alto = Number(leer('altoFotoMM')?.value || 50);
  const columnas = leer('columnasFoto')?.value || '2';
  const nivel = typeof nivelDetalleCroquis !== 'undefined' &&
    ['simple', 'intermedio', 'pericial'].includes(nivelDetalleCroquis)
    ? nivelDetalleCroquis
    : 'simple';
  const orientacion = leer('croquisOrientacion')?.value || 'portrait';
  const papel = leer('croquisPapel')?.value || 'A4';
  const zoom = Number(leer('zoomCroquisControl')?.value || 1);

  return {
    version: 1,
    fotografias: {
      porPagina: ['auto', '4', '6', '8'].includes(porPagina) ? porPagina : '6',
      altoMM: Number.isFinite(alto) ? Math.max(30, Math.min(105, alto)) : 50,
      columnas: ['2', '3'].includes(String(columnas)) ? String(columnas) : '2'
    },
    croquis: {
      nivelDetalle: nivel,
      orientacion: ['portrait', 'landscape'].includes(orientacion) ? orientacion : 'portrait',
      papel: ['A4', 'A3', 'A5', 'Letter', 'Legal'].includes(papel) ? papel : 'A4',
      zoom: Number.isFinite(zoom) ? Math.max(0.7, Math.min(5, zoom)) : 1
    }
  };
}

async function calcularHuellaSHA256(contenido) {
  if (!window.crypto?.subtle || typeof TextEncoder === 'undefined') {
    throw new Error('Este navegador no ofrece SHA-256 en un contexto seguro. Abrí la aplicación mediante HTTPS para verificar la integridad.');
  }
  const bytes = new TextEncoder().encode(contenido);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

// SHA-256 incremental: permite verificar los JSON heredados v1 sin crear una
// segunda cadena de ~90 MB ni un ArrayBuffer del mismo tamaño en memoria.
function crearSHA256Incremental() {
  const constantes = new Uint32Array([
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ]);
  const estado = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const bloque = new Uint8Array(64);
  const palabras = new Uint32Array(64);
  let usados = 0;
  let bytesTotales = 0;

  const rotar = (x,n) => (x >>> n) | (x << (32-n));
  function comprimir(datos, inicio) {
    for (let i=0;i<16;i++) {
      const p=inicio+i*4;
      palabras[i]=((datos[p]<<24)|(datos[p+1]<<16)|(datos[p+2]<<8)|datos[p+3])>>>0;
    }
    for (let i=16;i<64;i++) {
      const x=palabras[i-15], y=palabras[i-2];
      const s0=rotar(x,7)^rotar(x,18)^(x>>>3);
      const s1=rotar(y,17)^rotar(y,19)^(y>>>10);
      palabras[i]=(palabras[i-16]+s0+palabras[i-7]+s1)>>>0;
    }
    let a=estado[0],b=estado[1],c=estado[2],d=estado[3],e=estado[4],f=estado[5],g=estado[6],h=estado[7];
    for(let i=0;i<64;i++){
      const s1=rotar(e,6)^rotar(e,11)^rotar(e,25);
      const ch=(e&f)^(~e&g);
      const t1=(h+s1+ch+constantes[i]+palabras[i])>>>0;
      const s0=rotar(a,2)^rotar(a,13)^rotar(a,22);
      const maj=(a&b)^(a&c)^(b&c);
      const t2=(s0+maj)>>>0;
      h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
    }
    estado[0]=(estado[0]+a)>>>0;estado[1]=(estado[1]+b)>>>0;
    estado[2]=(estado[2]+c)>>>0;estado[3]=(estado[3]+d)>>>0;
    estado[4]=(estado[4]+e)>>>0;estado[5]=(estado[5]+f)>>>0;
    estado[6]=(estado[6]+g)>>>0;estado[7]=(estado[7]+h)>>>0;
  }
  function update(datos) {
    if (!(datos instanceof Uint8Array)) throw new TypeError('SHA-256 incremental requiere Uint8Array.');
    bytesTotales += datos.length;
    let posicion=0;
    if(usados){
      const tomar=Math.min(64-usados,datos.length);
      bloque.set(datos.subarray(0,tomar),usados);usados+=tomar;posicion+=tomar;
      if(usados===64){comprimir(bloque,0);usados=0;}
    }
    while(posicion+64<=datos.length){comprimir(datos,posicion);posicion+=64;}
    if(posicion<datos.length){bloque.set(datos.subarray(posicion),0);usados=datos.length-posicion;}
  }
  function digest() {
    const bits=bytesTotales*8;
    bloque[usados++]=0x80;
    if(usados>56){bloque.fill(0,usados);comprimir(bloque,0);usados=0;}
    bloque.fill(0,usados,56);
    const alto=Math.floor(bits/0x100000000), bajo=bits>>>0;
    bloque[56]=(alto>>>24)&255;bloque[57]=(alto>>>16)&255;bloque[58]=(alto>>>8)&255;bloque[59]=alto&255;
    bloque[60]=(bajo>>>24)&255;bloque[61]=(bajo>>>16)&255;bloque[62]=(bajo>>>8)&255;bloque[63]=bajo&255;
    comprimir(bloque,0);
    return Array.from(estado, n=>n.toString(16).padStart(8,'0')).join('');
  }
  return { update, digest };
}

// Reproduce exactamente el orden compacto de JSON.stringify para objetos
// provenientes de JSON.parse, emitiendo fragmentos en vez del registro entero.
async function calcularHuellaJSONSHA256(valor) {
  if (typeof TextEncoder === 'undefined') throw new Error('TextEncoder no está disponible para verificar la integridad.');
  const hash=crearSHA256Incremental();
  const encoder=new TextEncoder();
  let bytesDesdeCesion=0;
  const emitir=async texto=>{
    const tamano=16384;
    for(let inicio=0;inicio<texto.length;){
      let fin=Math.min(texto.length,inicio+tamano);
      const ultimo=texto.charCodeAt(fin-1);
      if(fin<texto.length && ultimo>=0xD800 && ultimo<=0xDBFF) fin--;
      const bytes=encoder.encode(texto.slice(inicio,fin));
      hash.update(bytes);
      bytesDesdeCesion+=bytes.length;
      inicio=fin;
      // Ceder periódicamente al navegador para que la importación no congele
      // la interfaz mientras verifica un expediente fotográfico voluminoso.
      if(bytesDesdeCesion>=1048576){
        bytesDesdeCesion=0;
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
  };
  const recorrer=async dato=>{
    if(dato===null){await emitir('null');return;}
    const tipo=typeof dato;
    if(tipo==='string'){
      await emitir(JSON.stringify(dato));
      return;
    }
    if(tipo==='number'||tipo==='boolean'){
      await emitir(JSON.stringify(dato));
      return;
    }
    if(Array.isArray(dato)){
      await emitir('[');
      for(let i=0;i<dato.length;i++){if(i)await emitir(',');await recorrer(dato[i]);}
      await emitir(']');
      return;
    }
    if(tipo==='object'){
      await emitir('{');
      const claves=Object.keys(dato);
      for(let i=0;i<claves.length;i++){
        if(i)await emitir(',');
        await emitir(JSON.stringify(claves[i]));await emitir(':');
        await recorrer(dato[claves[i]]);
      }
      await emitir('}');
      return;
    }
    throw new Error('El registro contiene un valor no representable en JSON; no se puede verificar su integridad.');
  };
  await recorrer(valor);
  return hash.digest();
}

function validarEstructuraRegistroPericia(item) {
  const esIdValido = id =>
    (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ||
    (typeof id === 'string' && id.trim().length > 0);
  const esFotoValida = foto => {
    if (!foto || typeof foto !== 'object' || Array.isArray(foto)) return false;
    const tieneVistaInline = typeof foto.dataUrl === 'string' &&
      /^data:image\/(?:jpeg|png|webp);base64,/i.test(foto.dataUrl);
    const tieneVistaReferenciada = typeof foto.referenciasAdjuntos?.['foto-preview'] === 'string' &&
      foto.referenciasAdjuntos['foto-preview'].length > 0;
    return tieneVistaInline || tieneVistaReferenciada;
  };

  return Boolean(
    item && typeof item === 'object' && !Array.isArray(item) &&
    esIdValido(item.id) &&
    (item.fotos === undefined || (Array.isArray(item.fotos) && item.fotos.every(esFotoValida))) &&
    (item.vehiculosList === undefined || Array.isArray(item.vehiculosList)) &&
    (item.croquisElementos === undefined || Array.isArray(item.croquisElementos))
  );
}

function proyectarRegistroParaIntegridad(registro) {
  const proyeccion = { ...registro };
  delete proyeccion._integridad;
  // Las imágenes se verifican individualmente por SHA-256; excluir sus cadenas
  // Base64 evita serializar otra vez cientos de MB solo para sellar metadatos.
  delete proyeccion.croquisFijadoDataUrl;
  delete proyeccion.fondoPlanoDataUrl;
  if (Array.isArray(registro.fotos)) {
    proyeccion.fotos = registro.fotos.map(foto => {
      const metadatos = { ...(foto || {}) };
      delete metadatos.dataUrl;
      delete metadatos.dataUrlOriginal;
      delete metadatos.blobOriginal;
      return metadatos;
    });
  }
  return proyeccion;
}

function crearManifiestoAdjuntos(paquete) {
  return (paquete?.adjuntos || []).map(adjunto => ({
    rol: String(adjunto.rol || ''),
    elementoId: String(adjunto.elementoId || ''),
    mimeType: String(adjunto.mimeType || ''),
    tamano: Number(adjunto.tamano) || 0,
    sha256: String(adjunto.sha256 || '').toLowerCase()
  }));
}

function verificarManifiestoAdjuntos(sello, paquete) {
  if (!Array.isArray(sello.adjuntos)) {
    throw new Error('El sello no contiene el manifiesto de fotografías y anexos.');
  }
  const esperado = sello.adjuntos;
  const actual = crearManifiestoAdjuntos(paquete);
  const validar = item => item && typeof item === 'object' &&
    typeof item.rol === 'string' && typeof item.elementoId === 'string' &&
    typeof item.mimeType === 'string' && Number.isSafeInteger(item.tamano) &&
    item.tamano > 0 && typeof item.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(item.sha256);
  if (!esperado.every(validar) || esperado.length !== actual.length) {
    throw new Error('El manifiesto de anexos está incompleto o no coincide con el contenido.');
  }
  for (let i = 0; i < esperado.length; i++) {
    const a = esperado[i], b = actual[i];
    if (a.rol !== b.rol || a.elementoId !== b.elementoId ||
        a.mimeType !== b.mimeType || a.tamano !== b.tamano ||
        String(a.sha256).toLowerCase() !== b.sha256) {
      throw new Error('La huella SHA-256 de una fotografía o anexo no coincide. El archivo pudo haber sido alterado o dañado.');
    }
  }
}

async function verificarSelloIntegridadPericia(registroSellado) {
  const sello = registroSellado?._integridad;
  if (!sello) return { verificado: false, registro: registroSellado };

  if (![1, 2].includes(sello.version) || sello.algoritmo !== 'SHA-256' ||
      typeof sello.huella !== 'string' || !/^[a-f0-9]{64}$/i.test(sello.huella) ||
      sello.registroId == null || typeof sello.identidadRegistro !== 'string' ||
      !Object.prototype.hasOwnProperty.call(sello, 'claveExpediente') ||
      !(sello.claveExpediente === null || typeof sello.claveExpediente === 'string') ||
      (sello.version === 2 && !Array.isArray(sello.adjuntos))) {
    throw new Error('El sello de integridad está incompleto o tiene un formato desconocido.');
  }

  const registro = { ...registroSellado };
  delete registro._integridad;

  if (String(registro.id) !== String(sello.registroId)) {
    throw new Error('El identificador de la pericia no coincide con el sello de integridad.');
  }
  if (String(registro.identidadRegistro || '') !== sello.identidadRegistro) {
    throw new Error('La identidad del expediente no coincide con el sello de integridad.');
  }

  const claveExpediente = obtenerClaveNaturalPericia(registro);
  if ((claveExpediente || null) !== (sello.claveExpediente || null)) {
    throw new Error('La identificación COP/sumario/año no coincide con el sello de integridad.');
  }

  // Los archivos heredados v1 conservan su verificación íntegra original.
  // Los nuevos v2 sellan metadatos aquí y verifican cada Blob tras prepararlo.
  const huellaCalculada = sello.version === 1
    ? await calcularHuellaJSONSHA256(registro)
    : await calcularHuellaSHA256(JSON.stringify(proyectarRegistroParaIntegridad(registro)));
  if (huellaCalculada.toLowerCase() !== sello.huella.toLowerCase()) {
    throw new Error('La huella SHA-256 no coincide. El archivo pudo haber sido alterado o dañado; no se importó ningún registro.');
  }

  return { verificado: true, version: sello.version, sello, registro };
}

function aplicarPreferenciasCaso(preferencias) {
  if (!preferencias || typeof preferencias !== 'object' || Array.isArray(preferencias) ||
      Number(preferencias.version) !== 1) return false;
  const foto = preferencias.fotografias || {};
  const croquis = preferencias.croquis || {};
  const establecer = (id, valor, permitidos) => {
    const campo = document.getElementById(id);
    if (!campo || valor == null) return;
    if (permitidos && !permitidos.includes(String(valor))) return;
    campo.value = String(valor);
  };

  establecer('fotosPorPagina', foto.porPagina, ['auto', '4', '6', '8']);
  if (foto.altoMM != null && Number.isFinite(Number(foto.altoMM))) {
    establecer('altoFotoMM', Math.max(30, Math.min(105, Number(foto.altoMM))));
  }
  establecer('columnasFoto', foto.columnas, ['2', '3']);

  establecer('croquisOrientacion', croquis.orientacion, ['portrait', 'landscape']);
  establecer('croquisPapel', croquis.papel, ['A4', 'A3', 'A5', 'Letter', 'Legal']);
  if (['simple', 'intermedio', 'pericial'].includes(croquis.nivelDetalle) &&
      typeof configurarNivelDetalleCroquis === 'function') {
    configurarNivelDetalleCroquis(croquis.nivelDetalle);
  }
  if (croquis.zoom != null && Number.isFinite(Number(croquis.zoom)) &&
      typeof establecerZoomCalzada === 'function') {
    establecerZoomCalzada(Math.max(0.7, Math.min(5, Number(croquis.zoom))));
  }
  if (typeof recalcularLayoutFotos === 'function') recalcularLayoutFotos();
  if (typeof actualizarFichaCroquis === 'function') actualizarFichaCroquis();
  if (typeof actualizarIndicadorZoomCroquis === 'function') actualizarIndicadorZoomCroquis();
  if (typeof dibujarCroquis === 'function') dibujarCroquis();
  return true;
}

// El control de acceso establece el nombre de DB antes de cargar este módulo.
const nombreDBAutoPeritIA = typeof window.AUTOPERITIA_DB_NAME === 'string' &&
  /^PericiasVialesCABA_DB(?:_[A-Za-z0-9_-]+)?$/.test(window.AUTOPERITIA_DB_NAME)
  ? window.AUTOPERITIA_DB_NAME
  : 'PericiasVialesCABA_DB';
const requestDB = indexedDB.open(nombreDBAutoPeritIA, 5);
requestDB.onupgradeneeded = (e) => {
  db = e.target.result;
  let storeInformes;
  if (!db.objectStoreNames.contains("informes")) {
    storeInformes = db.createObjectStore("informes", { keyPath: "id" });
  } else {
    storeInformes = e.target.transaction.objectStore("informes");
  }
  if (!storeInformes.indexNames.contains("claveUnicidadCOP")) {
    // Índice no único: conserva registros históricos y copias de conflicto.
    // La actualización de metadatos ocurre dentro de la transacción versionchange;
    // no elimina pericias ni modifica su contenido pericial.
    storeInformes.createIndex("claveUnicidadCOP", "_claveUnicidadCOP", { unique: false });
    const cursorMigracion = storeInformes.openCursor();
    cursorMigracion.onsuccess = evento => {
      const cursor = evento.target.result;
      if (!cursor) return;
      const item = cursor.value || {};
      const clave = obtenerClaveUnicidadCOP(item);
      if (clave) item._claveUnicidadCOP = clave;
      else delete item._claveUnicidadCOP;
      cursor.update(item);
      cursor.continue();
    };
  }
  if (!db.objectStoreNames.contains("eliminaciones")) {
    db.createObjectStore("eliminaciones", { keyPath: "identidadRegistro" });
  }
  // El almacén binario se crea vacío. La actualización de esquema no migra,
  // elimina ni reescribe pericias existentes; la conversión será transaccional
  // y progresiva desde la capa AutoPeritIAAdjuntosLocales.
  if (!db.objectStoreNames.contains("adjuntos")) {
    const adjuntos = db.createObjectStore("adjuntos", { keyPath: "clave" });
    adjuntos.createIndex("periciaId", "periciaId", { unique: false });
    adjuntos.createIndex("rol", "rol", { unique: false });
  }
  // Área temporal para restauraciones progresivas. Cada expediente y sus Blob
  // se preparan aquí antes de tocar informes/adjuntos definitivos. La clave de
  // sesión permite descartar una importación interrumpida sin afectar la base.
  if (!db.objectStoreNames.contains("importacionTemporal")) {
    const temporal = db.createObjectStore("importacionTemporal", { keyPath: "clave" });
    temporal.createIndex("sesion", "sesion", { unique: false });
    temporal.createIndex("sesionOrden", ["sesion", "orden"], { unique: true });
  }
};
requestDB.onblocked = () => {
  const texto = document.getElementById('syncTexto');
  const punto = document.getElementById('syncDot');
  if (texto) texto.textContent = 'Cerrá otras pestañas de AutoPeritIA para actualizar la base local';
  if (punto) punto.className = 'dot warn';
  console.warn('La apertura de IndexedDB está bloqueada por otra conexión de una versión anterior.');
};
requestDB.onerror = () => {
  const texto = document.getElementById('syncTexto');
  const punto = document.getElementById('syncDot');
  if (texto) texto.textContent = 'No se pudo abrir la base de datos local';
  if (punto) punto.className = 'dot warn';
  console.error('No se pudo abrir IndexedDB:', requestDB.error);
};
requestDB.onsuccess = (e) => {
  const conexion = e.target.result;
  db = conexion;
  conexion.onversionchange = () => {
    conexion.close();
    if (db === conexion) db = null;
    const texto = document.getElementById('syncTexto');
    const punto = document.getElementById('syncDot');
    if (texto) texto.textContent = 'La base local se actualizó. Recargá AutoPeritIA para continuar';
    if (punto) punto.className = 'dot warn';
  };

  actualizarEstadoSyncUI();
  // La base histórica permanece inactiva durante la redacción. El contador,
  // las listas y la sincronización se consultan únicamente a pedido del operador.
  actualizarEstadoAlmacenamientoLocal();
};

async function actualizarEstadoAlmacenamientoLocal() {
  const contador = document.getElementById('dbCounter');
  if (!contador) return;

  let indicador = document.getElementById('storageStatus');
  if (!indicador) {
    indicador = document.createElement('span');
    indicador.id = 'storageStatus';
    indicador.setAttribute('role', 'status');
    indicador.setAttribute('aria-live', 'polite');
    indicador.style.cssText = 'font-size:0.78rem;color:var(--muted);';
    contador.parentNode?.appendChild(indicador);
  }

  const storage = navigator.storage;
  if (!storage) {
    indicador.textContent = 'Almacenamiento: protección no disponible';
    indicador.title = 'El navegador no expone la API de almacenamiento persistente. AutoPeritIA continúa guardando localmente mediante IndexedDB.';
    return;
  }

  try {
    let persistente = false;
    if (typeof storage.persisted === 'function') {
      persistente = await storage.persisted();
    }
    // Solicitar persistencia al navegador reduce el riesgo de que elimine
    // IndexedDB automáticamente bajo presión de almacenamiento.
    if (!persistente && typeof storage.persist === 'function') {
      persistente = await storage.persist();
    }

    let estimacion = null;
    if (typeof storage.estimate === 'function') {
      try { estimacion = await storage.estimate(); } catch (_) {}
    }
    const bytesUso = Number(estimacion?.usage);
    const bytesCuota = Number(estimacion?.quota);
    const aMB = bytes => (bytes / (1024 * 1024)).toLocaleString('es-AR', {
      maximumFractionDigits: 1
    });
    const cuotaValida = Number.isFinite(bytesCuota) && bytesCuota > 0;
    const usoValido = Number.isFinite(bytesUso) && bytesUso >= 0;
    const porcentajeUso = usoValido && cuotaValida
      ? Math.min(100, Math.round((bytesUso / bytesCuota) * 100))
      : null;
    const detalleUso = usoValido
      ? 'Uso aproximado: ' + aMB(bytesUso) + ' MB' +
        (cuotaValida ? ' de ' + aMB(bytesCuota) + ' MB.' : '.')
      : 'El navegador no informó el espacio utilizado.';

    let nivelAlmacenamiento = 'normal';
    if (porcentajeUso != null && porcentajeUso >= 90) {
      nivelAlmacenamiento = 'critico';
      indicador.textContent = 'Espacio local crítico · ' + porcentajeUso + '% utilizado';
    } else if (porcentajeUso != null && porcentajeUso >= 75) {
      nivelAlmacenamiento = 'atencion';
      indicador.textContent = 'Espacio local elevado · ' + porcentajeUso + '% utilizado';
    } else {
      indicador.textContent = persistente
        ? 'Almacenamiento local protegido'
        : 'Almacenamiento local sin persistencia garantizada';
    }
    indicador.title = (persistente
      ? 'El navegador confirmó almacenamiento persistente para este sitio. '
      : 'El navegador no concedió almacenamiento persistente; puede aplicar políticas de limpieza. ') +
      detalleUso + ' Los respaldos externos siguen siendo recomendables.';
    indicador.dataset.persistente = persistente ? 'true' : 'false';
    indicador.dataset.nivel = nivelAlmacenamiento;
    if (porcentajeUso != null) {
      indicador.title = (indicador.title || '') + ' Ocupación estimada: ' + porcentajeUso + '%.';
    }
  } catch (error) {
    indicador.textContent = 'Almacenamiento: estado no confirmado';
    indicador.title = 'No se pudo consultar la protección del almacenamiento local. IndexedDB sigue disponible; revisá el espacio del dispositivo y mantené respaldos.';
    console.warn('No se pudo verificar la persistencia del almacenamiento local:', error);
  }
}

function guardarConfigSync() {
  const cfg = {
    sala: document.getElementById('syncSalaInput').value.trim(),
    url: document.getElementById('syncUrlInput').value.trim()
  };
  localStorage.setItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('pericias_caba_sync_cfg') : 'pericias_caba_sync_cfg', JSON.stringify(cfg));
  actualizarEstadoSyncUI();
  // Guardar la configuración no inicia una lectura completa ni una transferencia.
  // La sincronización queda reservada al botón explícito "Sincronizar ahora".
}

function actualizarEstadoSyncUI() {
  const cfg = JSON.parse(localStorage.getItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('pericias_caba_sync_cfg') : 'pericias_caba_sync_cfg') || '{}');
  const dot = document.getElementById('syncDot');
  const txt = document.getElementById('syncTexto');
  if (cfg.url && cfg.sala) {
    dot.className = 'dot ok';
    txt.textContent = `Sync Activa (${cfg.sala})`;
  } else if (cfg.sala) {
    dot.className = 'dot warn';
    txt.textContent = `Sala: ${cfg.sala} (Local/Manual)`;
  } else {
    dot.className = 'dot';
    txt.textContent = 'Sync: Solo Local';
  }
}

async function sincronizarAhora(silencioso = false) {
  if (!db) return;

  try {
    let cfg = {};
    try {
      cfg = JSON.parse(localStorage.getItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('pericias_caba_sync_cfg') : 'pericias_caba_sync_cfg') || '{}');
    } catch (_) {
      throw new Error('La configuración de sincronización local está dañada. No se modificó ninguna base.');
    }
    if (!cfg.url || !cfg.sala) {
      if (!silencioso) alert('Configurá una Sala y URL de sincronización o usá Exportar/Importar Respaldo.');
      return;
    }

    const tx = db.transaction(["informes", "eliminaciones"], "readonly");
    const estadoLocal = await new Promise((resolve, reject) => {
      const resultado = { informes: [], eliminaciones: [] };
      const reqInformes = tx.objectStore("informes").getAll();
      const reqEliminaciones = tx.objectStore("eliminaciones").getAll();
      reqInformes.onsuccess = () => { resultado.informes = reqInformes.result || []; };
      reqEliminaciones.onsuccess = () => { resultado.eliminaciones = reqEliminaciones.result || []; };
      const abortar = error => {
        try { tx.abort(); } catch (_) {}
        reject(error || new Error('No se pudo leer la base local antes de sincronizar.'));
      };
      reqInformes.onerror = () => abortar(reqInformes.error);
      reqEliminaciones.onerror = () => abortar(reqEliminaciones.error);
      tx.oncomplete = () => resolve(resultado);
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura de la base local.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la lectura de la base local.'));
    });
    if (estadoLocal.eliminaciones.length) {
      throw new Error('La sincronización por endpoint propio no transporta marcas de eliminación y podría recuperar pericias borradas. Para sincronizar con eliminaciones protegidas, usá Google Drive o la transferencia directa.');
    }
    const locales = estadoLocal.informes;
    if (locales.some(registro => Number(registro?.versionAlmacenamientoAdjuntos) === 1)) {
      throw new Error('La sincronización por endpoint todavía no admite registros con adjuntos Blob. No se modificó la base local; usá la transferencia directa o el respaldo Drive mientras se completa esta integración.');
    }

    const getResp = await fetch(cfg.url + '?sala=' + encodeURIComponent(cfg.sala));
    if (!getResp.ok) {
      const detalle = await getResp.text().catch(() => '');
      throw new Error('El servicio remoto no permitió leer la base (' + getResp.status + '). No se envió ni reemplazó ningún dato. ' + detalle.slice(0, 180));
    }
    const dataRemota = await getResp.json();
    let remotos;
    if (Array.isArray(dataRemota)) remotos = dataRemota;
    else if (dataRemota && Array.isArray(dataRemota.informes)) remotos = dataRemota.informes;
    else throw new Error('El servicio remoto devolvió un formato desconocido. No se modificó ninguna base.');
    if (!Array.isArray(remotos) || !remotos.every(validarEstructuraRegistroPericia)) {
      throw new Error('El servicio remoto devolvió un respaldo con estructura inválida. No se modificó la base local.');
    }
    const remotosVerificados = [];
    for (const registroRemoto of remotos) {
      if (registroRemoto?._integridad) {
        const verificacion = await verificarSelloIntegridadPericia(registroRemoto);
        remotosVerificados.push(verificacion.registro);
      } else {
        // Compatibilidad con servicios y respaldos anteriores al sello SHA-256.
        remotosVerificados.push(registroRemoto);
      }
    }
    remotos = remotosVerificados;

    const clonarRegistroRemoto = registro => {
      if (typeof structuredClone === 'function') return structuredClone(registro);
      // Los registros remotos ya fueron validados como JSON; evitar referencias anidadas compartidas.
      return JSON.parse(JSON.stringify(registro));
    };
    const mapaFusion = new Map();
    locales.forEach(item => {
      if (item && item.id != null) mapaFusion.set(String(item.id), item);
    });

    remotos.forEach(remOriginal => {
      if (!remOriginal || remOriginal.id == null) return;
      const rem = clonarRegistroRemoto(remOriginal);
      const key = String(rem.id);
      const loc = mapaFusion.get(key);

      const copiaConflictoExistente = Array.from(mapaFusion.values()).find(item =>
        String(item.idConflictoOrigen ?? '') === key
      );
      if (copiaConflictoExistente) {
        if ((rem.actualizadoEn || 0) > (copiaConflictoExistente.actualizadoEn || 0)) {
          mapaFusion.set(String(copiaConflictoExistente.id), {
            ...rem,
            id: copiaConflictoExistente.id,
            identidadRegistro: copiaConflictoExistente.identidadRegistro,
            idConflictoOrigen: key,
            firmaConflictoOrigen: obtenerFirmaPericia(rem),
            estadoSync: 'Conflicto de identidad: copia preservada para revisión'
          });
        }
        return;
      }

      if (!loc) {
        const mismaPericia = Array.from(mapaFusion.values()).find(item => mismaIdentidadPericia(item, rem));
        if (mismaPericia) {
          const identidad = mismaPericia.identidadRegistro ||
            rem.identidadRegistro || obtenerIdentidadLegadaPericia(mismaPericia) ||
            obtenerIdentidadLegadaPericia(rem);
          if ((rem.actualizadoEn || 0) > (mismaPericia.actualizadoEn || 0)) {
            mapaFusion.set(String(mismaPericia.id), {
              ...rem, id: mismaPericia.id, identidadRegistro: identidad || undefined,
              estadoSync: 'Actualizado desde remoto'
            });
          } else if (identidad && !mismaPericia.identidadRegistro) {
            mapaFusion.set(String(mismaPericia.id), { ...mismaPericia, identidadRegistro: identidad });
          }
          return;
        }
        const claveNatural = obtenerClaveIdentidadPericia(rem);
        const mismaClaveNatural = claveNatural && Array.from(mapaFusion.values()).find(item =>
          obtenerClaveIdentidadPericia(item) === claveNatural
        );
        if (mismaClaveNatural) {
          const copia = rem.idConflictoOrigen != null && rem.firmaConflictoOrigen
            ? rem
            : crearCopiaConflictoPericia(rem, rem.id);
          mapaFusion.set(String(copia.id), copia);
          return;
        }
        // Una numeración COP repetida con otro sumario también es una colisión:
        // preservar el registro recibido como conflicto, nunca como alta normal.
        const mismaNumeracionCOP = buscarDuplicadoCOP(rem, Array.from(mapaFusion.values()));
        if (mismaNumeracionCOP) {
          const copia = rem.idConflictoOrigen != null && rem.firmaConflictoOrigen
            ? rem
            : crearCopiaConflictoPericia(rem, rem.id);
          mapaFusion.set(String(copia.id), copia);
          return;
        }
        const identidadRemota = rem.identidadRegistro || obtenerIdentidadLegadaPericia(rem);
        mapaFusion.set(key, identidadRemota ? { ...rem, identidadRegistro: identidadRemota } : rem);
        return;
      }

      if (mismaIdentidadPericia(loc, rem)) {
        const identidad = loc.identidadRegistro || rem.identidadRegistro ||
          obtenerIdentidadLegadaPericia(loc) || obtenerIdentidadLegadaPericia(rem);
        if ((rem.actualizadoEn || 0) > (loc.actualizadoEn || 0)) {
          mapaFusion.set(key, { ...rem, identidadRegistro: identidad || undefined, estadoSync: 'Actualizado desde remoto' });
        } else if (identidad && !loc.identidadRegistro) {
          mapaFusion.set(key, { ...loc, identidadRegistro: identidad });
        }
        return;
      }

      const copia = crearCopiaConflictoPericia(rem, rem.id);
      mapaFusion.set(String(copia.id), copia);
    });

    const fusionados = Array.from(mapaFusion.values());
    // La red pudo demorar mientras el usuario editaba o eliminaba una pericia.
    // Releer informes y tombstones dentro de la transacción final evita pisar
    // cambios recientes o resucitar una identidad eliminada durante la espera.
    if (!db || !db.objectStoreNames ||
        !db.objectStoreNames.contains("informes") ||
        !db.objectStoreNames.contains("eliminaciones")) {
      throw new Error('La conexión local de IndexedDB dejó de estar disponible durante la sincronización. No se envió la fusión al servidor; volvé a intentar.');
    }
    let informesParaEnviar = fusionados;
    const txW = db.transaction(["informes", "eliminaciones"], "readwrite");
    await new Promise((resolve, reject) => {
      txW.oncomplete = () => resolve(true);
      txW.onerror = () => reject(txW.error || new Error('No se pudo confirmar la fusión local.'));
      txW.onabort = () => reject(txW.error || new Error('La fusión local fue cancelada.'));
      const storeW = txW.objectStore("informes");
      const reqActuales = storeW.getAll();
      const reqEliminacionesActuales = txW.objectStore("eliminaciones").getAll();
      let actuales = null;
      let eliminacionesActuales = null;
      let aplicacionIniciada = false;
      const aplicarFusionSegura = () => {
        if (aplicacionIniciada || actuales === null || eliminacionesActuales === null) return;
        aplicacionIniciada = true;
        const identidadDe = registro => String(
          registro?.identidadRegistro ||
          obtenerIdentidadLegadaPericia(registro) ||
          registro?.id ||
          ''
        ).trim();
        const identidadesEliminadas = new Set(
          eliminacionesActuales.map(marca => String(marca?.identidadRegistro || '').trim()).filter(Boolean)
        );
        // Reconstruir el payload con la instantánea local más reciente: puede haber
        // altas o ediciones mientras se esperaba la respuesta del endpoint.
        const mapaPayload = new Map(fusionados
          .filter(itemFusion => {
            const identidad = identidadDe(itemFusion);
            return !identidad || !identidadesEliminadas.has(identidad);
          })
          .map(itemFusion => [String(itemFusion.id), itemFusion]));
        actuales.forEach(actual => {
          const identidadActual = identidadDe(actual);
          if (identidadActual && identidadesEliminadas.has(identidadActual)) return;
          const entrada = Array.from(mapaPayload.entries()).find(([id, item]) =>
            id === String(actual.id) || mismaIdentidadPericia(item, actual)
          );
          if (!entrada) {
            mapaPayload.set(String(actual.id), actual);
            return;
          }
          const fechaLocal = Number(actual.actualizadoEn) || 0;
          const fechaPayload = Number(entrada[1].actualizadoEn) || 0;
          if (fechaLocal >= fechaPayload) {
            mapaPayload.delete(entrada[0]);
            mapaPayload.set(String(actual.id), actual);
          }
        });
        informesParaEnviar = Array.from(mapaPayload.values()).filter(itemFusion => {
          const identidad = identidadDe(itemFusion);
          return !identidad || !identidadesEliminadas.has(identidad);
        });
        fusionados.forEach(itemFusion => {
          const identidad = identidadDe(itemFusion);
          if (identidad && identidadesEliminadas.has(identidad)) return;
          const actualPorId = actuales.find(item => String(item.id) === String(itemFusion.id));
          const actualPorIdentidad = actualPorId || actuales.find(item => mismaIdentidadPericia(item, itemFusion));
          if (actualPorIdentidad) {
            const fechaActual = Number(actualPorIdentidad.actualizadoEn) || 0;
            const fechaFusion = Number(itemFusion.actualizadoEn) || 0;
            // En igualdad de marcas temporales gana la versión local: no hay
            // evidencia suficiente para afirmar que la copia remota sea más nueva.
            if (fechaActual >= fechaFusion) return;
            const fusionIndexada = {
              ...itemFusion,
              id: actualPorIdentidad.id,
              identidadRegistro: actualPorIdentidad.identidadRegistro || itemFusion.identidadRegistro
            };
            const claveFusion = obtenerClaveUnicidadCOP(fusionIndexada);
            if (claveFusion) fusionIndexada._claveUnicidadCOP = claveFusion;
            else delete fusionIndexada._claveUnicidadCOP;
            storeW.put(fusionIndexada);
            return;
          }
          const itemFusionIndexado = { ...itemFusion };
          const claveFusion = obtenerClaveUnicidadCOP(itemFusionIndexado);
          if (claveFusion) itemFusionIndexado._claveUnicidadCOP = claveFusion;
          else delete itemFusionIndexado._claveUnicidadCOP;
          storeW.put(itemFusionIndexado);
        });
      };
      reqActuales.onsuccess = () => {
        actuales = reqActuales.result || [];
        aplicarFusionSegura();
      };
      reqEliminacionesActuales.onsuccess = () => {
        eliminacionesActuales = reqEliminacionesActuales.result || [];
        aplicarFusionSegura();
      };
      reqActuales.onerror = () => {
        try { txW.abort(); } catch (_) {}
        reject(reqActuales.error || new Error('No se pudo revalidar la base local antes de fusionar.'));
      };
      reqEliminacionesActuales.onerror = () => {
        try { txW.abort(); } catch (_) {}
        reject(reqEliminacionesActuales.error || new Error('No se pudieron revalidar las eliminaciones antes de fusionar.'));
      };
    });

    const postResp = await fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sala: cfg.sala, informes: informesParaEnviar })
    });
    if (!postResp.ok) {
      const detalle = await postResp.text().catch(() => '');
      throw new Error('El servicio remoto rechazó la actualización (' + postResp.status + '). La base local quedó conservada para reintentar. ' + detalle.slice(0, 180));
    }

    actualizarContadorBD();
    renderizarBD('basedatos');
    renderizarBD('mispericias');
    if (!silencioso) alert('Sincronización completada. Los conflictos de identidad se conservaron como copias separadas para revisión.');
  } catch (e) {
    console.error('Error de sincronización:', e);
    if (!silencioso) alert('No se pudo completar la sincronización. ' + (e?.message || 'Error desconocido.') + ' Los datos locales se conservaron; revisá la conexión y volvé a intentar.');
  }
}

function notificarCambioBaseLocal(origen, registroEliminado) {
  try {
    const detalle = { origen: String(origen || 'local'), fecha: Date.now() };
    if (registroEliminado && typeof registroEliminado === 'object') {
      detalle.registroEliminado = {
        id: String(registroEliminado.id),
        identidadRegistro: String(
          registroEliminado.identidadRegistro ||
          obtenerIdentidadLegadaPericia(registroEliminado) ||
          registroEliminado.id
        )
      };
    }
    window.dispatchEvent(new CustomEvent('autoperitia:base-local-modificada', { detail: detalle }));
  } catch (error) {
    console.warn('No se pudo notificar el cambio de la base local:', error);
  }
}

async function guardarEnBD(silencioso = false) {
  if (window.autoperitiaHidratacionIncompleta) {
    if (!silencioso) alert('La carga de la pericia anterior quedó incompleta. Recargá AutoPeritIA y volvé a abrir el expediente antes de guardar, para evitar asociar datos parciales a otro registro.');
    return false;
  }
  if (!db) {
    if (!silencioso) alert('La base de datos local todavía no está disponible. Esperá a que termine de inicializarse y volvé a guardar.');
    return false;
  }

  const leerValor = campoId => document.getElementById(campoId)?.value ?? '';
  const leerMarcado = campoId => Boolean(document.getElementById(campoId)?.checked);
  const origenActual = typeof detectarOrigenDispositivo === 'function'
    ? detectarOrigenDispositivo()
    : 'Dispositivo';
  const ahoraTs = Date.now();
  const idRegistro = informeActualId == null ? generarIdentificadorPericia() : informeActualId;
  const registro = {
    id: idRegistro,
    identidadRegistro: identidadPericiaActual || (informeActualId == null ? idRegistro : null),
    actualizadoEn: ahoraTs,
    origen: origenActual,
    estadoSync: origenActual.includes('Móvil') ? 'Borrador de campo' : 'Revisado en PC',
    fechaGuardado: new Date().toLocaleDateString('es-AR'),
    numInforme: leerValor('numInforme'),
    sumario: leerValor('sumario'),
    comisaria: leerValor('comisaria'),
    fiscalia: leerValor('fiscalia'),
    fiscaliaLibre: leerValor('fiscaliaLibre'),
    caratula: leerValor('caratula'),
    horaArribo: leerValor('horaArribo'),
    fechaInformeInput: leerValor('fechaInformeInput'),
    anioNumeracionCOP: informeActualId == null
      ? String(new Date().getFullYear())
      : (numeracionPericiaActual?.anio || obtenerAnioNumeracionCOP({ fechaInformeInput: leerValor('fechaInformeInput') })),
    periodoNumeracionCOP: informeActualId == null
      ? obtenerPeriodoNumeracionCOP(null, String(new Date().getFullYear()))
      : (numeracionPericiaActual?.periodo || obtenerPeriodoNumeracionCOP(null, numeracionPericiaActual?.anio || obtenerAnioNumeracionCOP({ fechaInformeInput: leerValor('fechaInformeInput') }))),
    usarFechaSistema: leerMarcado('usarFechaSistema'),
    consigna: leerValor('consigna'),
    lugarHecho: leerValor('lugarHecho'),
    ocularCalzada: leerValor('ocularCalzada'),
    ocularLuz: leerValor('ocularLuz'),
    ocularEscena: leerValor('ocularEscena'),
    ocularDetalle: leerValor('ocularDetalle'),
    vehiculosList: typeof vehiculosList !== 'undefined' && Array.isArray(vehiculosList) ? vehiculosList : [],
    notasExtra: leerValor('notasExtra'),
    elevDia: leerValor('elevDia'),
    elevMes: leerValor('elevMes'),
    elevAnio: leerValor('elevAnio'),
    cantFojas: leerValor('cantFojas'),
    elevacionResumenVehiculos: leerValor('elevacionResumenVehiculos'),
    elevacionIncluirFotos: document.getElementById('elevacionIncluirFotos')?.checked !== false,
    elevacionIncluirCroquis: document.getElementById('elevacionIncluirCroquis')?.checked !== false,
    elevacionIncluirOtros: Boolean(document.getElementById('elevacionIncluirOtros')?.checked),
    elevacionOtrosDetalle: leerValor('elevacionOtrosDetalle'),
    textoFinal: obtenerTextoInformePlano(),
    fotos: typeof fotosAnexo !== 'undefined' && Array.isArray(fotosAnexo) ? fotosAnexo : [],
    croquisElementos: typeof elementosCroquis !== 'undefined' && Array.isArray(elementosCroquis) ? elementosCroquis : [],
    croquisCondicion: leerValor('croquisCondicion'),
    croquisCooperacion: leerValor('croquisCooperacion'),
    croquisActuante: document.getElementById('croquisActuante')?.value || '',
    croquisOrientacion: document.getElementById('croquisOrientacion')?.value || 'portrait',
    croquisPapel: document.getElementById('croquisPapel')?.value || 'A4',
    croquisZoom: Number(document.getElementById('zoomCroquisControl')?.value || 1),
    preferenciasCaso: obtenerPreferenciasCasoActual(),
    croquisFijadoDataUrl: typeof croquisFijadoDataUrl !== 'undefined' ? croquisFijadoDataUrl : null
  };
  // El autoguardado nunca debe crear ni actualizar un registro sin contenido de trabajo.
  // Esta validación central protege también frente a eventos indirectos o carreras de la interfaz.
  const textoFinalReal = String(registro.textoFinal || '').trim();
  const tieneContenidoReal = [
    registro.numInforme, registro.sumario, registro.comisaria, registro.horaArribo,
    registro.consigna, registro.lugarHecho, registro.ocularCalzada, registro.ocularLuz,
    registro.ocularEscena, registro.ocularDetalle, registro.notasExtra,
    registro.croquisCondicion, registro.croquisCooperacion, registro.croquisActuante
  ].some(valor => String(valor || '').trim()) ||
    (Array.isArray(registro.vehiculosList) && registro.vehiculosList.some(v =>
      ['tipo', 'marcaModelo', 'dominio', 'posicionFinal', 'danos', 'sistemas']
        .some(campo => String(v?.[campo] || '').trim())
    )) ||
    (textoFinalReal && !textoFinalReal.startsWith('Completá los datos por solapas a la izquierda')) ||
    Boolean(registro.fotos?.length) ||
    Boolean(registro.croquisElementos?.length) ||
    Boolean(registro.croquisFijadoDataUrl);

  if (!tieneContenidoReal) {
    if (silencioso) {
      console.info('Autoguardado omitido: no hay contenido real en la pericia.');
      return true;
    }
    alert('No se guardó la pericia porque todavía no contiene datos de trabajo. Completá algún dato, incorporá fotografías, agregá elementos al croquis o redactá el informe antes de guardar.');
    return false;
  }

  if (!registro.identidadRegistro) registro.identidadRegistro = obtenerIdentidadLegadaPericia(registro);

  const claveUnicidadCOP = obtenerClaveUnicidadCOP(registro);
  if (claveUnicidadCOP) registro._claveUnicidadCOP = claveUnicidadCOP;
  else delete registro._claveUnicidadCOP;
  try {
    const resultadoGuardado = await window.AutoPeritIAAdjuntosLocales.guardarRegistroAtomico(
      db,
      registro,
      existentes => !claveUnicidadCOP || !buscarDuplicadoCOP(registro, existentes)
    );

    if (!resultadoGuardado.guardado) {
      if (!silencioso) {
        alert('No se guardó la pericia porque ya existe un expediente con el mismo COP, año y período de numeración, aunque tenga otro sumario. Abrí el expediente existente para continuar, en lugar de crear un COP duplicado.');
      }
      return false;
    }

    // Tras confirmar el guardado, las fotos conservan su vista optimizada y
    // sus referencias binarias, pero liberan los Data URL originales de RAM.
    // La exportación y los respaldos recuperan el original desde IndexedDB.
    if (typeof fotosAnexo !== 'undefined' && Array.isArray(fotosAnexo) && Array.isArray(resultadoGuardado.registro?.fotos)) {
      fotosAnexo.forEach((foto, indice) => {
        const persistida = resultadoGuardado.registro.fotos[indice];
        if (!foto || !persistida) return;
        if (String(foto.id ?? indice) !== String(persistida.id ?? indice)) return;
        if (persistida.referenciasAdjuntos) {
          foto.referenciasAdjuntos = { ...persistida.referenciasAdjuntos };
        }
        delete foto.dataUrlOriginal;
        delete foto.blobOriginal;
      });
    }

    // El identificador solo queda asignado después de confirmar la escritura.
    informeActualId = registro.id;
    identidadPericiaActual = registro.identidadRegistro || null;
    numeracionPericiaActual = {
      anio: obtenerAnioNumeracionCOP(registro),
      periodo: obtenerPeriodoNumeracionCOP(registro)
    };
    actualizarContadorBD();
    notificarCambioBaseLocal('guardado');
    if (!silencioso) alert('Informe guardado en la base local.');
    return true;
  } catch (error) {
    console.error('Error al guardar el informe en IndexedDB:', error);
    const detalle = error?.name === 'QuotaExceededError'
      ? 'El almacenamiento local no tiene espacio suficiente.'
      : (error?.message || 'Error desconocido de almacenamiento.');
    if (!silencioso) alert('No se pudo guardar el informe. ' + detalle);
    return false;
  }
}
function actualizarContadorBD() {
  const seccionBase = document.getElementById('tab-basedatos');
  if (!db || !seccionBase || seccionBase.classList.contains('hidden')) return;
  const tx = db.transaction(["informes"], "readonly");
  const req = tx.objectStore("informes").count();
  req.onsuccess = () => {
    document.getElementById('dbCounter').textContent = `Base Local: ${req.result} informes`;
  };
}

// Agrupa las pulsaciones de búsqueda para no releer, ordenar y filtrar
// toda la base IndexedDB por cada tecla. Las actualizaciones de negocio
// siguen llamando renderizarBD() directamente y se reflejan sin demora.
const temporizadoresBusquedaBD = new Map();
function programarRenderizadoBusquedaBD(vista = 'basedatos') {
  const clave = vista === 'mispericias' ? 'mispericias' : 'basedatos';
  const anterior = temporizadoresBusquedaBD.get(clave);
  if (anterior) clearTimeout(anterior);
  const temporizador = setTimeout(() => {
    temporizadoresBusquedaBD.delete(clave);
    renderizarBD(clave);
  }, 180);
  temporizadoresBusquedaBD.set(clave, temporizador);
}

function renderizarBD(vista = 'basedatos') {
  const esMisPericias = vista === 'mispericias';
  const seccion = document.getElementById(esMisPericias ? 'tab-mispericias' : 'tab-basedatos');
  if (!db || !seccion || seccion.classList.contains('hidden')) return;
  const idBuscador = esMisPericias ? 'buscadorMisPericias' : 'buscadorDB';
  const idLista = esMisPericias ? 'listaMisPericias' : 'listaBD';
  const escaparTexto = valor => typeof escapeHTML === 'function'
    ? escapeHTML(valor)
    : String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const normalizarBusqueda = valor => String(valor ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-AR').trim();
  const filtro = normalizarBusqueda(document.getElementById(idBuscador)?.value || '');
  const tx = db.transaction(["informes"], "readonly");
  // Recorrer de a un registro y conservar solo los campos necesarios para
  // el listado. getAll() retenía simultáneamente todos los informes completos,
  // incluidas las Data URL de fotografías de expedientes legados.
  const registrosCapturados = [];
  const req = tx.objectStore("informes").openCursor();
  req.onsuccess = () => {
    const cursor = req.result;
    if (cursor) {
      const origen = cursor.value || {};
      registrosCapturados.push({
        id: origen.id,
        numInforme: origen.numInforme,
        sumario: origen.sumario,
        anioNumeracionCOP: origen.anioNumeracionCOP,
        periodoNumeracionCOP: origen.periodoNumeracionCOP,
        fechaInformeInput: origen.fechaInformeInput,
        fechaGuardado: origen.fechaGuardado,
        actualizadoEn: origen.actualizadoEn,
        fechaCreacion: origen.fechaCreacion,
        lugarHecho: origen.lugarHecho,
        textoFinal: origen.textoFinal,
        caratula: origen.caratula,
        comisaria: origen.comisaria,
        fiscalia: origen.fiscalia,
        fiscaliaLibre: origen.fiscaliaLibre,
        consigna: origen.consigna,
        ocularDetalle: origen.ocularDetalle,
        notasExtra: origen.notasExtra,
        estadoSync: origen.estadoSync,
        origen: origen.origen,
        vehiculosList: Array.isArray(origen.vehiculosList)
          ? origen.vehiculosList.map(v => ({
              dominio: v?.dominio, marcaModelo: v?.marcaModelo,
              tipo: v?.tipo, danos: v?.danos, posicionFinal: v?.posicionFinal
            }))
          : [],
        _cantidadFotos: Array.isArray(origen.fotos) ? origen.fotos.length : 0,
        _cantidadMarcas: (Array.isArray(origen.croquisElementos) ? origen.croquisElementos.length : 0) +
          (origen.croquisFijadoDataUrl ? 1 : 0)
      });
      cursor.continue();
      return;
    }
    const lista = document.getElementById(idLista);
    if (!lista) return;
    lista.innerHTML = '';
    const extraerNumeroCOP = registro => {
      const coincidencia = String(registro?.numInforme ?? '').trim().match(/\d+/);
      if (!coincidencia) return null;
      const numero = Number(coincidencia[0]);
      return Number.isFinite(numero) ? numero : null;
    };
    const registrosOrdenados = registrosCapturados.sort((a, b) => {
      const copA = extraerNumeroCOP(a);
      const copB = extraerNumeroCOP(b);
      if (copA == null && copB != null) return 1;
      if (copA != null && copB == null) return -1;
      if (copA != null && copB != null && copA !== copB) return copB - copA;
      const fechaA = Number(a.actualizadoEn || a.fechaCreacion || a.id) || 0;
      const fechaB = Number(b.actualizadoEn || b.fechaCreacion || b.id) || 0;
      return fechaB - fechaA;
    });
    const registros = registrosOrdenados.filter(r => {
      if (!filtro) return true;
      const vehiculos = Array.isArray(r.vehiculosList) ? r.vehiculosList.flatMap(v => [
        v?.dominio, v?.marcaModelo, v?.tipo, v?.danos, v?.posicionFinal
      ]) : [];
      const textos = [
        r.numInforme, r.sumario, obtenerAnioNumeracionCOP(r),
        r.fechaInformeInput, r.fechaGuardado, r.lugarHecho, r.textoFinal,
        r.caratula, r.comisaria, r.fiscalia, r.fiscaliaLibre,
        r.consigna, r.ocularDetalle, r.notasExtra, r.estadoSync,
        ...vehiculos
      ];
      return textos.some(valor => normalizarBusqueda(valor).includes(filtro));
    });

    if (esMisPericias) {
      const contador = document.getElementById('misPericiasCount');
      if (contador) contador.textContent = registros.length + (registros.length === 1 ? ' actuación' : ' actuaciones') +
        (filtro ? ' · filtradas' : '');
    }
    if (registros.length === 0) {
      lista.innerHTML = '<p class="mispericias-empty">No se encontraron actuaciones con esos criterios.</p>';
      return;
    }

    registros.forEach(r => {
      const esCampo = normalizarBusqueda(r.estadoSync).includes('campo');
      const badgeClass = esCampo ? 'badge-campo' : 'badge-pc';
      const div = document.createElement('div');
      div.className = 'db-item';
      const anio = obtenerAnioNumeracionCOP(r);
      const fecha = r.fechaInformeInput || r.fechaGuardado || 'Fecha no consignada';
      const cantidadFotos = Number(r._cantidadFotos) || 0;
      const cantidadMarcas = Number(r._cantidadMarcas) || 0;
      div.innerHTML = `
        <div class="db-info">
          <strong>Informe N° ${escaparTexto(r.numInforme || 'S/N')}/${escaparTexto(anio)} · Sumario: ${escaparTexto(r.sumario || 'N/A')}</strong>
          <span class="badge-estado ${badgeClass}">${escaparTexto(r.estadoSync || 'Local')}</span>
          <p>Fecha: ${escaparTexto(fecha)} · ${escaparTexto(r.origen || 'Dispositivo')} · ${escaparTexto(r.lugarHecho || 'Sin ubicación')} · 📷 ${cantidadFotos} fotos · 🗺️ ${cantidadMarcas} marcas</p>
        </div>
        <div class="db-item-actions">
          <button type="button" class="btn-primary" data-accion-registro="abrir">Abrir / Continuar</button>
          <button type="button" class="btn-success" data-accion-registro="exportar">Exportar pericia (.APX)</button>
          <button type="button" class="btn-success" data-accion-registro="archivo">📦 Descargar carpeta (.ZIP)</button>
          <button type="button" class="btn-danger" data-accion-registro="eliminar">Eliminar</button>
        </div>
      `;
      const estadoArchivo = document.createElement("small");
      estadoArchivo.className = "db-item-status";
      estadoArchivo.setAttribute("role", "status");
      estadoArchivo.setAttribute("aria-live", "polite");
      div.querySelector(".db-info").appendChild(estadoArchivo);
      div.querySelector('[data-accion-registro="abrir"]').addEventListener("click", () => cargarDesdeBD(r.id));
      div.querySelector('[data-accion-registro="exportar"]').addEventListener("click", () => exportarPericiaIndividual(r.id));
      const botonArchivo = div.querySelector('[data-accion-registro="archivo"]');
      botonArchivo.addEventListener("click", () => {
        if (typeof window.crearArchivoFotograficoPericial !== "function") {
          estadoArchivo.textContent = "El módulo de archivo pericial todavía no está disponible. Recargá la aplicación.";
          return;
        }
        window.crearArchivoFotograficoPericial(r.id, estadoArchivo, botonArchivo);
      });
      div.querySelector('[data-accion-registro="eliminar"]').addEventListener("click", () => eliminarDeBD(r.id));
      lista.appendChild(div);
    });
  };
}

async function cargarDesdeBD(id, mantenerTab = false) {
  if (!db) {
    alert('La base de datos local todavía no está disponible.');
    return;
  }

  // No reemplazar el editor con otra pericia hasta confirmar el trabajo actual.
  if (typeof fotosPendientesProcesamiento !== 'undefined' && fotosPendientesProcesamiento > 0) {
    alert('Hay fotografías todavía en procesamiento. Esperá a que terminen de incorporarse antes de cambiar de pericia.');
    return;
  }
  // En una actualización remota, Drive ya confirmó la fusión en IndexedDB y
  // autoperitiaRecargarPericiaActiva verificó que no haya edición local pendiente.
  // Guardar aquí el formulario visible (todavía antiguo) volvería a pisar la versión
  // remota recién incorporada. El guardado previo solo corresponde al cambio manual.
  if (!mantenerTab) {
    const guardadoPrevio = await guardarEnBD(true);
    if (!guardadoPrevio) {
      alert('No se abrió la otra pericia porque no se pudo confirmar el guardado de la que está en pantalla. Tus datos actuales permanecen disponibles.');
      return;
    }
  }

  // Al cambiar de expediente, liberar las referencias temporales a originales
  // que quedaron en caché durante la captura y el autoguardado anterior.
  window.AutoPeritIAAdjuntosLocales.limpiarCacheMemoria();

  const tx = db.transaction(["informes"], "readonly");
  const req = tx.objectStore("informes").get(id);

  req.onsuccess = async () => {
    let r;
    try {
      r = await window.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(db, req.result);
    } catch (error) {
      console.error('No se pudo verificar o recuperar los anexos de la pericia:', error);
      alert('No se abrió la pericia porque no se pudieron recuperar íntegramente sus fotografías o croquis. Los datos locales no fueron modificados.');
      return;
    }
    if (!r) {
      alert('No se encontró el informe solicitado en la base local.');
      return;
    }

    try {
    window.autoperitiaHidratacionIncompleta = true;
    const establecerValor = (campoId, valor) => {
      const campo = document.getElementById(campoId);
      if (campo) campo.value = valor ?? '';
    };

    establecerValor('numInforme', r.numInforme);
    establecerValor('sumario', r.sumario);
    establecerValor('comisaria', r.comisaria);
    establecerValor('fiscalia', r.fiscalia ?? 'OESTE');
    establecerValor('fiscaliaLibre', r.fiscaliaLibre);
    if (typeof actualizarCampoFiscaliaLibre === 'function') actualizarCampoFiscaliaLibre();
    establecerValor('caratula', r.caratula);
    establecerValor('horaArribo', r.horaArribo);

    const usarFechaSistema = r.usarFechaSistema !== false;
    document.getElementById('usarFechaSistema').checked = usarFechaSistema;
    toggleFechaSistema();
    // Restaurar también una fecha vacía: no conservar la del informe abierto antes.
    establecerValor('fechaInformeInput', r.fechaInformeInput);

    establecerValor('consigna', r.consigna);
    establecerValor('lugarHecho', r.lugarHecho);
    establecerValor('ocularCalzada', r.ocularCalzada);
    establecerValor('ocularLuz', r.ocularLuz);
    establecerValor('ocularEscena', r.ocularEscena);
    establecerValor('ocularDetalle', r.ocularDetalle);

    vehiculosList = Array.isArray(r.vehiculosList) && r.vehiculosList.length
      ? r.vehiculosList
      : [{ tipo: '', marcaModelo: '', dominio: '', posicionFinal: '', danos: '', sistemas: '' }];
    vehiculosList.forEach(v => { if (v && v.dominio != null) v.dominio = String(v.dominio).toLocaleUpperCase('es-AR'); });
    renderizarVehiculos();

    establecerValor('notasExtra', r.notasExtra);
    establecerValor('elevDia', r.elevDia);
    establecerValor('elevMes', r.elevMes);
    establecerValor('elevAnio', r.elevAnio || new Date().getFullYear());
    establecerValor('cantFojas', r.cantFojas || '2');
    establecerValor('elevacionResumenVehiculos', r.elevacionResumenVehiculos);
    establecerValor('elevacionOtrosDetalle', r.elevacionOtrosDetalle);
    ['elevacionIncluirFotos','elevacionIncluirCroquis','elevacionIncluirOtros'].forEach(id => {
      const campo = document.getElementById(id);
      if (campo) campo.checked = (id === 'elevacionIncluirFotos' || id === 'elevacionIncluirCroquis') ? r[id] !== false : r[id] === true;
    });
    establecerTextoInformePlano(r.textoFinal ?? '');
    textoEditadoManualmente = false;

    fotosAnexo = Array.isArray(r.fotos) ? r.fotos : [];
    elementosCroquis = Array.isArray(r.croquisElementos) ? r.croquisElementos : [];
    // Reemplazar también los snapshots globales: la IA y las integraciones
    // deben recibir únicamente el croquis de la pericia que acaba de abrirse.
    window.elementosCroquisAnexoII = JSON.parse(JSON.stringify(elementosCroquis));
    window.croquisFijadoDataUrl = r.croquisFijadoDataUrl || null;
    if (typeof actualizarNotaElevacion === 'function') actualizarNotaElevacion();

    establecerValor('croquisCondicion', r.croquisCondicion);
    establecerValor('croquisCooperacion', r.croquisCooperacion);
    establecerValor('croquisActuante', r.croquisActuante);
    establecerValor('croquisOrientacion', r.croquisOrientacion ?? 'portrait');
    establecerValor('croquisPapel', r.croquisPapel ?? 'A4');
    croquisFijadoDataUrl = r.croquisFijadoDataUrl || null;

    if (typeof establecerZoomCalzada === 'function') establecerZoomCalzada(r.croquisZoom ?? 1);
    // Restaurar las preferencias propias del expediente. Los registros antiguos,
    // anteriores a este bloque, reciben valores neutros y conservan sus datos históricos
    // de orientación, papel y zoom, sin heredar preferencias del expediente abierto antes.
    const preferenciasAplicadas = r.preferenciasCaso
      ? aplicarPreferenciasCaso(r.preferenciasCaso)
      : false;
    if (!preferenciasAplicadas) {
      aplicarPreferenciasCaso({
        version: 1,
        fotografias: { porPagina: '6', altoMM: 50, columnas: '2' },
        croquis: {
          nivelDetalle: 'simple',
          orientacion: r.croquisOrientacion ?? 'portrait',
          papel: r.croquisPapel ?? 'A4',
          zoom: r.croquisZoom ?? 1
        }
      });
    }
    if (typeof actualizarFichaCroquis === 'function') actualizarFichaCroquis();
    if (typeof actualizarIndicadorZoomCroquis === 'function') actualizarIndicadorZoomCroquis();
    if (typeof dibujarCroquis === 'function') dibujarCroquis();

    recalcularFojasTotales();
    renderizarGaleria();
    actualizarNotaElevacion();
    if (!mantenerTab) cambiarTab('editor', document.querySelectorAll('.tab-btn')[0]);
    // La identidad activa se actualiza solo cuando concluyó toda la hidratación.
    informeActualId = r.id;
    identidadPericiaActual = r.identidadRegistro || obtenerIdentidadLegadaPericia(r) || null;
    numeracionPericiaActual = {
      anio: obtenerAnioNumeracionCOP(r),
      periodo: obtenerPeriodoNumeracionCOP(r)
    };
    window.autoperitiaHidratacionIncompleta = false;
    } catch (errorHidratacionDOM) {
      window.autoperitiaHidratacionIncompleta = true;
      console.error('No se pudo completar la hidratación del editor:', errorHidratacionDOM);
      alert('No se pudo completar la carga de todos los campos. El guardado quedó bloqueado para evitar mezclar datos; recargá AutoPeritIA y volvé a abrir el expediente.');
    }
  };

  req.onerror = () => {
    console.error('Error al recuperar el informe desde IndexedDB:', req.error);
    alert('No se pudo recuperar el informe de la base local. Intentá nuevamente.');
  };
}
function eliminarDeBD(id) {
  if (!db) {
    alert('La base de datos local todavía no está disponible.');
    return;
  }

  // No permitir borrar el registro que permanece abierto en el editor:
  // el autoguardado podría volver a escribirlo con los datos aún visibles.
  if (informeActualId != null && String(id) === String(informeActualId)) {
    alert('Esta pericia está abierta y en edición. Para eliminarla, primero abrí otra pericia o iniciá una nueva. Así evitamos que el autoguardado vuelva a crear el registro.');
    return;
  }

  if (!confirm('¿Eliminar este informe?')) return;
  const tx = db.transaction(["informes", "eliminaciones", "adjuntos"], "readwrite");
  const store = tx.objectStore("informes");
  const storeEliminaciones = tx.objectStore("eliminaciones");
  let registroEliminado = null;
  let errorEliminacion = null;
  const consulta = store.get(id);
  consulta.onsuccess = () => {
    registroEliminado = consulta.result || null;
    if (!registroEliminado) return;
    const identidad = String(
      registroEliminado.identidadRegistro ||
      obtenerIdentidadLegadaPericia(registroEliminado) ||
      registroEliminado.id
    ).trim();
    if (!identidad) {
      errorEliminacion = new Error('No se pudo determinar la identidad de la pericia. No se eliminó el registro.');
      try { tx.abort(); } catch (_) {}
      return;
    }
    // La marca y el borrado se confirman en una única transacción IndexedDB.
    // Si cualquiera de las dos operaciones falla, ambas se revierten.
    storeEliminaciones.put({
      id: String(registroEliminado.id),
      identidadRegistro: identidad,
      eliminadoEn: Date.now()
    });
    window.AutoPeritIAAdjuntosLocales.eliminarAdjuntosEnTransaccion(tx, id);
    store.delete(id);
  };
  consulta.onerror = () => {
    errorEliminacion = consulta.error || new Error('No se pudo leer la pericia antes de eliminarla.');
    try { tx.abort(); } catch (_) {}
  };
  tx.oncomplete = () => {
    renderizarBD('basedatos');
    renderizarBD('mispericias');
    actualizarContadorBD();
    if (registroEliminado) notificarCambioBaseLocal('eliminacion', registroEliminado);
  };
  tx.onabort = () => {
    alert(errorEliminacion?.message ||
      'No se pudo confirmar la eliminación y su marca de protección. La pericia permanece en la base local.');
  };
  tx.onerror = () => {
    errorEliminacion = tx.error || errorEliminacion;
  };
}

async function nuevoInforme() {
  // Antes de limpiar, confirmar la persistencia del trabajo actual.
  // Así, el botón «Nuevo / Limpiar» nunca descarta una pericia sin guardar.
  if (typeof fotosPendientesProcesamiento !== 'undefined' && fotosPendientesProcesamiento > 0) {
    alert('Hay fotografías todavía en procesamiento. Esperá a que terminen de incorporarse antes de iniciar una nueva pericia.');
    return false;
  }

  const guardadoPrevio = await guardarEnBD(true);
  if (!guardadoPrevio) {
    alert('No se inició una nueva pericia porque no se pudo confirmar el guardado del trabajo actual. Tus datos permanecen en pantalla para que puedas reintentar.');
    return false;
  }

  // Desvincular el nuevo expediente de cualquier registro anterior.
  informeActualId = null;
  identidadPericiaActual = null;
  numeracionPericiaActual = null;
  textoEditadoManualmente = false;

  // Limpiar datos propios del expediente.
  [
    'numInforme', 'sumario', 'comisaria', 'horaArribo', 'consigna',
    'lugarHecho', 'ocularCalzada', 'ocularLuz', 'ocularEscena',
    'ocularDetalle', 'notasExtra', 'croquisCondicion',
    'croquisCooperacion', 'croquisActuante'
  ].forEach(id => {
    const campo = document.getElementById(id);
    if (campo) campo.value = '';
  });

  // Restablecer valores administrativos predeterminados.
  const fiscalia = document.getElementById('fiscalia');
  if (fiscalia) fiscalia.value = 'OESTE';
  const fiscaliaLibre = document.getElementById('fiscaliaLibre');
  if (fiscaliaLibre) fiscaliaLibre.value = '';
  if (typeof actualizarCampoFiscaliaLibre === 'function') actualizarCampoFiscaliaLibre();
  const caratula = document.getElementById('caratula');
  if (caratula) caratula.value = 'LESIONES CULPOSAS';

  // La fecha del nuevo informe se establece nuevamente con la fecha del sistema.
  const usarFechaSistema = document.getElementById('usarFechaSistema');
  if (usarFechaSistema) usarFechaSistema.checked = true;
  if (typeof toggleFechaSistema === 'function') toggleFechaSistema();

  // Reiniciar fotografías y el archivo pendiente del selector.
  fotosAnexo = [];
  const inputFotos = document.getElementById('inputFotos');
  if (inputFotos) inputFotos.value = '';

  // Reiniciar todos los estados transitorios y gráficos del croquis.
  croquisFijadoDataUrl = null;
  elementosCroquis = [];
  // Evitar que una pericia nueva herede referencias visuales de la anterior.
  window.croquisFijadoDataUrl = null;
  window.elementosCroquisAnexoII = [];
  window.nivelDetalleCroquisAnexoII = 'simple';
  fondoPlanoImg = null;
  lineaEnCurso = null;
  elementoSeleccionadoIdx = -1;
  arrastrandoIdx = -1;
  verticeViaSeleccionado = null;
  offsetArrastre = { x: 0, y: 0 };
  herramientaActual = 'mover';

  if (controladorBusquedaMapa) {
    controladorBusquedaMapa.abort();
    controladorBusquedaMapa = null;
  }
  secuenciaBusquedaMapa++;
  if (marcadorMapa) {
    marcadorMapa.remove();
    marcadorMapa = null;
  }
  ultimaInterseccionInfo = null;

  // Restablecer parámetros de presentación del croquis.
  const valoresCroquis = {
    croquisOrientacion: 'portrait',
    croquisPapel: 'A4',
    croquisRotacion: '0',
    croquisEscala: '100',
    croquisEtiqueta: 'V1'
  };
  Object.entries(valoresCroquis).forEach(([id, valor]) => {
    const campo = document.getElementById(id);
    if (campo) campo.value = valor;
  });
  const escalaValor = document.getElementById('croquisEscalaValor');
  if (escalaValor) escalaValor.textContent = '100%';

  if (typeof establecerZoomCalzada === 'function') establecerZoomCalzada(1);
  // Un expediente nuevo comienza con preferencias documentales neutras,
  // sin heredar la configuración particular del expediente anterior.
  aplicarPreferenciasCaso({
    version: 1,
    fotografias: { porPagina: '6', altoMM: 50, columnas: '2' },
    croquis: { nivelDetalle: 'simple', orientacion: 'portrait', papel: 'A4', zoom: 1 }
  });
  document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
  const botonMover = document.querySelector('.tool-btn[onclick*="seleccionarHerramienta(\'mover\'"]');
  if (botonMover) botonMover.classList.add('active');

  vehiculosList = [{
    tipo: '', marcaModelo: '', dominio: '',
    posicionFinal: '', danos: '', sistemas: ''
  }];
  renderizarVehiculos();

  const resultado = document.getElementById('resultadoInforme');
  if (resultado) {
    resultado.innerText = 'Completá los datos por solapas a la izquierda y presioná "Redactar Informe Completo"...';
  }

  if (typeof actualizarFichaCroquis === 'function') actualizarFichaCroquis();
  if (typeof dibujarCroquis === 'function') dibujarCroquis();
  recalcularFojasTotales();
  renderizarGaleria();
  actualizarNotaElevacion();
  return true;
}

async function exportarPericiaIndividual(id) {
  if (!db) {
    alert('La base de datos local todavía no está disponible.');
    return;
  }

  try {
    // En PC, ofrecer una estructura real de carpetas mediante el selector nativo del navegador.
    // En móviles se genera un paquete de transferencia APX para compartir o descargar.
    let directorioBaseSeleccionado = null;
    const esDispositivoMovil = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (!esDispositivoMovil && window.isSecureContext &&
        typeof window.showDirectoryPicker === 'function') {
      const guardarEnCarpetas = confirm(
        '¿Crear la estructura de carpetas AUTO PERITIA en la PC?\n\n' +
        'Seleccioná la carpeta donde se creará AUTO PERITIA. Dentro se organizará la pericia por COP, sumario y año.'
      );
      if (guardarEnCarpetas) {
        try {
          directorioBaseSeleccionado = await window.showDirectoryPicker({ mode: 'readwrite' });
        } catch (errorSelector) {
          if (errorSelector?.name === 'AbortError') return;
          throw errorSelector;
        }
      }
    }

    // Si se exporta la pericia actualmente abierta, confirmar primero su última edición.
    if (informeActualId != null && String(informeActualId) === String(id)) {
      const guardado = await guardarEnBD(true);
      if (!guardado) {
        alert('No se pudo confirmar el último guardado. No se exportó el archivo para evitar generar un respaldo incompleto.');
        return;
      }
    }

    const tx = db.transaction(["informes"], "readonly");
    const registroLeido = await new Promise((resolve, reject) => {
      const req = tx.objectStore("informes").get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('No se pudo leer la pericia seleccionada.'));
    });

    if (!registroLeido) {
      alert('No se encontró la pericia seleccionada en la base local.');
      return;
    }
    // En móvil y en descargas individuales de PC, el formato APX separa
    // metadatos y fotografías originales para no hidratar cientos de MB Base64.
    if (esDispositivoMovil || !directorioBaseSeleccionado) {
      let registroAPX=registroLeido;
      let adjuntosAPX=await leerAdjuntosExportacion(id);
      const tieneDatosInline=Array.isArray(registroAPX.fotos)&&registroAPX.fotos.some(f=>f?.dataUrl||f?.dataUrlOriginal||f?.blobOriginal);
      if(tieneDatosInline||registroAPX.croquisFijadoDataUrl||registroAPX.fondoPlanoDataUrl) {
        const preparado=await window.AutoPeritIAAdjuntosLocales.prepararRegistroParaPersistencia(
          registroAPX,{liberarDataUrlOrigen:true}
        );
        registroAPX=preparado.registro;
        const porClave=new Map(adjuntosAPX.map(a=>[String(a.clave),a]));
        preparado.adjuntos.forEach(a=>porClave.set(String(a.clave),a));
        adjuntosAPX=Array.from(porClave.values());
      }
      const clavesReferenciadas=new Set();
      (registroAPX.fotos||[]).forEach(foto=>{
        Object.values(foto?.referenciasAdjuntos||{}).forEach(clave=>{
          if(typeof clave==='string'&&clave)clavesReferenciadas.add(clave);
        });
      });
      Object.values(registroAPX.referenciasAdjuntos||{}).forEach(clave=>{
        if(typeof clave==='string'&&clave)clavesReferenciadas.add(clave);
      });
      adjuntosAPX=adjuntosAPX.filter(adjunto=>clavesReferenciadas.has(String(adjunto.clave)));
      const disponibles=new Set(adjuntosAPX.map(adjunto=>String(adjunto.clave)));
      const faltantes=[...clavesReferenciadas].filter(clave=>!disponibles.has(clave));
      if(faltantes.length) throw new Error('La pericia tiene '+faltantes.length+
        ' adjunto(s) referenciado(s) que no están disponibles. No se generó un archivo incompleto.');
      if(!registroAPX.identidadRegistro) registroAPX.identidadRegistro=obtenerIdentidadLegadaPericia(registroAPX)||String(registroAPX.id);
      if(!registroAPX.versionAlmacenamientoAdjuntos) registroAPX.versionAlmacenamientoAdjuntos=1;
      if(!registroAPX.referenciasAdjuntos) registroAPX.referenciasAdjuntos={version:1};
      const huella=await calcularHuellaSHA256(JSON.stringify(proyectarRegistroParaIntegridad(registroAPX)));
      const entradas=[{nombre:APX_MANIFEST,blob:null}];
      const manifiestoAdjuntos=[];
      const manifiestoRegistro=[];
      for(let indice=0;indice<adjuntosAPX.length;indice++) {
        const adjunto=adjuntosAPX[indice];
        if(!(adjunto?.blob instanceof Blob)||!adjunto.clave||!adjunto.rol||!adjunto.elementoId) {
          throw new Error('Falta un archivo binario asociado a la pericia. No se generó el paquete.');
        }
        const ruta='adjuntos/'+String(indice).padStart(8,'0')+'.bin';
        const descriptor={
          ruta,clave:String(adjunto.clave),periciaId:String(adjunto.periciaId),
          rol:String(adjunto.rol),elementoId:String(adjunto.elementoId),
          mimeType:String(adjunto.mimeType||adjunto.blob.type||'application/octet-stream'),
          tamano:Number(adjunto.tamano)||adjunto.blob.size,
          sha256:String(adjunto.sha256||'').toLowerCase(),
          actualizadoEn:Number(adjunto.actualizadoEn)||Date.now()
        };
        if(!descriptor.sha256) throw new Error('Un adjunto no tiene huella SHA-256.');
        manifiestoAdjuntos.push(descriptor);
        manifiestoRegistro.push({
          rol:descriptor.rol,elementoId:descriptor.elementoId,
          mimeType:descriptor.mimeType,tamano:descriptor.tamano,sha256:descriptor.sha256
        });
        entradas.push({nombre:ruta,blob:adjunto.blob});
      }
      registroAPX._integridad={
        version:2,algoritmo:'SHA-256',huella,
        registroId:String(registroAPX.id),
        identidadRegistro:String(registroAPX.identidadRegistro||''),
        claveExpediente:obtenerClaveNaturalPericia(registroAPX),
        adjuntos:manifiestoRegistro
      };
      if(Array.isArray(registroAPX.fotos)) {
        registroAPX.fotos=registroAPX.fotos.map(foto=>{
          const copia={...foto};
          delete copia.dataUrl; delete copia.dataUrlOriginal; delete copia.blobOriginal;
          return copia;
        });
      }
      delete registroAPX.croquisFijadoDataUrl; delete registroAPX.fondoPlanoDataUrl;
      const manifiesto={
        aplicacion:'AutoPeritIA',tipo:'respaldo-pericia-individual',
        version:2,formato:'APX-1',cantidad:1,
        informes:[registroAPX],adjuntos:manifiestoAdjuntos
      };
      entradas[0].blob=new Blob([JSON.stringify(manifiesto)],{type:'application/json'});
      const archivo=await crearArchivoAPX(entradas);
      const limpiarNombre=valor=>String(valor||'').normalize('NFD')
        .replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-')
        .replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'sin-dato';
      const anio=obtenerAnioNumeracionCOP(registroAPX);
      const cop=limpiarNombre(registroAPX.numInforme||'sin-cop');
      const sumario=limpiarNombre(registroAPX.sumario||'sin-sumario');
      const fileName='Pericia_COP-'+cop+'_Sumario-'+sumario+'_Anio-'+anio+'.apx';
      const file=new File([archivo],fileName,{type:APX_MIME});
      if(navigator.canShare&&navigator.canShare({files:[file]})) {
        try { await navigator.share({files:[file],title:'AutoPeritIA · Pericia individual',text:'Respaldo pericial con fotografías originales separadas.'}); return; }
        catch(errorCompartir) {}
      }
      const url=URL.createObjectURL(file);
      const link=document.createElement('a');
      link.href=url; link.download=fileName;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      return;
    }
    const registro = await window.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(db, registroLeido, { incluirOriginales: true });

    // La huella se calcula sobre el contenido completo de una sola pericia.
    // No se incorpora a IndexedDB: pertenece únicamente al archivo exportado.
    const registroExportado = { ...registro };
    delete registroExportado._integridad;
    registroExportado.identidadRegistro = registroExportado.identidadRegistro ||
      obtenerIdentidadLegadaPericia(registroExportado) || '';
    // El sello v2 verifica metadatos sin serializar Base64 y agrega una
    // huella SHA-256 independiente por cada fotografía/anexo binario.
    const paqueteIntegridad = await window.AutoPeritIAAdjuntosLocales.prepararRegistroParaPersistencia(registroExportado);
    const huella = await calcularHuellaSHA256(
      JSON.stringify(proyectarRegistroParaIntegridad(registroExportado))
    );
    registroExportado._integridad = {
      version: 2,
      algoritmo: 'SHA-256',
      huella,
      registroId: String(registroExportado.id),
      identidadRegistro: String(registroExportado.identidadRegistro || ''),
      claveExpediente: obtenerClaveNaturalPericia(registroExportado),
      adjuntos: crearManifiestoAdjuntos(paqueteIntegridad)
    };

    // Mantiene el formato de lista que ya acepta el importador, con exactamente un registro.
    const jsonStr = JSON.stringify([registroExportado], null, 2);
    const limpiarNombre = valor => String(valor || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'sin-dato';

    // El año de carpeta/nombre es el de numeración del COP, no necesariamente
    // el año de la fecha del hecho o de la fecha consignada en el informe.
    const anio = typeof obtenerAnioNumeracionCOP === 'function'
      ? obtenerAnioNumeracionCOP(registro)
      : String(registro.anioNumeracionCOP || 'sin-anio');
    const cop = limpiarNombre(registro.numInforme || 'sin-cop');
    const sumario = limpiarNombre(registro.sumario || 'sin-sumario');
    const fileName = 'Pericia_COP-' + cop + '_Sumario-' + sumario + '_Anio-' + anio + '.json';

    if (directorioBaseSeleccionado) {
      const carpetaAplicacion = directorioBaseSeleccionado.name === 'AUTO PERITIA'
        ? directorioBaseSeleccionado
        : await directorioBaseSeleccionado.getDirectoryHandle('AUTO PERITIA', { create: true });
      const identificadorPericia = cop + ' - ' + sumario + ' - ' + anio;
      const carpetaPericia = await carpetaAplicacion.getDirectoryHandle(identificadorPericia, { create: true });

      const carpetaInforme = await carpetaPericia.getDirectoryHandle('Informe', { create: true });
      const carpetaFotos = await carpetaPericia.getDirectoryHandle('Anexo I - Fotografías', { create: true });
      const carpetaCroquis = await carpetaPericia.getDirectoryHandle('Anexo II - Croquis', { create: true });
      const carpetaRespaldo = await carpetaPericia.getDirectoryHandle('Respaldo de datos', { create: true });

      // Completa el respaldo local de los anexos sin alterar los datos originales de IndexedDB.
      const erroresAnexos = [];
      let fotosGuardadas = 0;
      let fotosOriginalesGuardadas = 0;
      let fondoPlanoGuardado = false;
      let croquisGuardados = 0;
      const nombreSeguro = valor => String(valor || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-+/g, '-')
        .replace(/^-|-$/g, '').slice(0, 36) || 'sin-dato';
      const escribirArchivo = async (directorio, nombre, contenido) => {
        const handle = await directorio.getFileHandle(nombre, { create: true });
        const writable = await handle.createWritable();
        try {
          await writable.write(contenido);
          await writable.close();
        } catch (error) {
          try { await writable.abort(); } catch (_) {}
          throw error;
        }
      };
      const convertirDataURLABlob = async dataUrl => {
        if (typeof dataUrl !== 'string' || !/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(dataUrl)) {
          throw new Error('La imagen no contiene un Data URL válido.');
        }
        const respuesta = await fetch(dataUrl);
        if (!respuesta.ok) throw new Error('No se pudo convertir la imagen almacenada.');
        return respuesta.blob();
      };

      for (let indice = 0; indice < (Array.isArray(registro.fotos) ? registro.fotos.length : 0); indice++) {
        const foto = registro.fotos[indice];
        const baseFoto = 'Foto_' + String(indice + 1).padStart(3, '0') + '_' +
          nombreSeguro(foto && foto.sectorToma || 'Fotografia') + '_' +
          nombreSeguro(foto && foto.id != null ? foto.id : String(indice + 1));
        try {
          const blobVista = await convertirDataURLABlob(foto && foto.dataUrl);
          const extensionVista = blobVista.type.includes('png') ? 'png' :
            (blobVista.type.includes('webp') ? 'webp' : 'jpg');
          await escribirArchivo(carpetaFotos, baseFoto + '_Vista.' + extensionVista, blobVista);
          fotosGuardadas++;
        } catch (errorVista) {
          erroresAnexos.push('Vista de fotografía ' + (indice + 1) + ': ' +
            String(errorVista && errorVista.message || errorVista));
        }
        if (foto && foto.dataUrlOriginal) {
          try {
            const blobOriginal = await convertirDataURLABlob(foto.dataUrlOriginal);
            const extensionOriginal = blobOriginal.type.includes('png') ? 'png' :
              (blobOriginal.type.includes('webp') ? 'webp' : 'jpg');
            await escribirArchivo(carpetaFotos, baseFoto + '_Original.' + extensionOriginal, blobOriginal);
            fotosOriginalesGuardadas++;
          } catch (errorOriginal) {
            erroresAnexos.push('Original de fotografía ' + (indice + 1) + ': ' +
              String(errorOriginal && errorOriginal.message || errorOriginal));
          }
        }
      }

      let imagenCroquisRespaldo = registro.croquisFijadoDataUrl || '';
      if (!imagenCroquisRespaldo && Array.isArray(registro.croquisElementos) &&
          registro.croquisElementos.length && typeof dibujarCroquis === 'function') {
        const canvasCroquisRespaldo = document.getElementById('canvasCroquis');
        if (canvasCroquisRespaldo) {
          const estadoCroquisAnterior = {
            elementos: elementosCroquis,
            fondo: fondoPlanoImg,
            seleccionado: elementoSeleccionadoIdx,
            puntoInicio: puntoInicioTrazo,
            herramienta: herramientaActual
          };
          try {
            elementosCroquis = registro.croquisElementos;
            fondoPlanoImg = null;
            elementoSeleccionadoIdx = -1;
            puntoInicioTrazo = null;
            herramientaActual = 'mover';
            dibujarCroquis();
            imagenCroquisRespaldo = canvasCroquisRespaldo.toDataURL('image/png');
          } catch (errorRenderCroquis) {
            erroresAnexos.push('No se pudo generar la vista del croquis: ' +
              String(errorRenderCroquis && errorRenderCroquis.message || errorRenderCroquis));
          } finally {
            elementosCroquis = estadoCroquisAnterior.elementos;
            fondoPlanoImg = estadoCroquisAnterior.fondo;
            elementoSeleccionadoIdx = estadoCroquisAnterior.seleccionado;
            puntoInicioTrazo = estadoCroquisAnterior.puntoInicio;
            herramientaActual = estadoCroquisAnterior.herramienta;
            dibujarCroquis();
          }
        }
      }
      if (imagenCroquisRespaldo) {
        try {
          const blobCroquis = await convertirDataURLABlob(imagenCroquisRespaldo);
          await escribirArchivo(carpetaCroquis, 'Croquis_Representacion.' +
            (blobCroquis.type.includes('png') ? 'png' : 'img'), blobCroquis);
          croquisGuardados++;
        } catch (errorCroquis) {
          erroresAnexos.push('Imagen del croquis: ' + String(errorCroquis && errorCroquis.message || errorCroquis));
        }
      }
      if (registro.fondoPlanoDataUrl) {
        try {
          const blobFondo = await convertirDataURLABlob(registro.fondoPlanoDataUrl);
          const extensionFondo = blobFondo.type.includes('png') ? 'png' :
            (blobFondo.type.includes('webp') ? 'webp' : 'jpg');
          await escribirArchivo(carpetaCroquis, 'Fondo_Plano_Original.' + extensionFondo, blobFondo);
          fondoPlanoGuardado = true;
          croquisGuardados++;
        } catch (errorFondo) {
          erroresAnexos.push('Fondo del plano: ' + String(errorFondo && errorFondo.message || errorFondo));
        }
      }
      if (Array.isArray(registro.croquisElementos) && registro.croquisElementos.length) {
        try {
          const fuenteCroquis = {
            version: 1,
            identificadorPericia: identificadorPericia,
            orientacion: registro.croquisOrientacion || 'portrait',
            papel: registro.croquisPapel || 'A4',
            elementos: registro.croquisElementos
          };
          await escribirArchivo(carpetaCroquis, 'Croquis_Elementos_Editables.json',
            JSON.stringify(fuenteCroquis, null, 2));
          croquisGuardados++;
        } catch (errorElementos) {
          erroresAnexos.push('Elementos editables del croquis: ' + String(errorElementos && errorElementos.message || errorElementos));
        }
      }
      const ahora = new Date();
      const dos = valor => String(valor).padStart(2, '0');
      const marcaTemporal = ahora.getFullYear() + dos(ahora.getMonth() + 1) + dos(ahora.getDate()) + '-' +
        dos(ahora.getHours()) + dos(ahora.getMinutes()) + dos(ahora.getSeconds()) + '-' +
        String(ahora.getMilliseconds()).padStart(3, '0');

      let informeFormalGuardado = false;
      let motivoErrorInforme = '';
      const textoInforme = String(registro.textoFinal || '');
      if (textoInforme.trim() && !textoInforme.startsWith('Completá los datos')) {
        try {
          if (typeof construirHTMLCuerpoInforme !== 'function') {
            throw new Error('No está disponible el módulo de exportación del informe formal.');
          }
          const htmlInforme = construirHTMLCuerpoInforme(textoInforme);
          const docSource = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>@page SectionInforme { size: 595.3pt 841.9pt; margin: 113.4pt 28.35pt 56.7pt 85.05pt; mso-header-margin: 28.35pt; mso-footer-margin: 28.35pt; mso-paper-source: 0; } div.SectionInforme { page: SectionInforme; } html, body { margin: 0; padding: 0; font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000; } p { orphans: 3; widows: 3; }</style></head><body><div class="SectionInforme">' + htmlInforme + '</div></body></html>';
          const nombreInforme = 'Informe_Tecnico_COP-' + cop + '_Sumario-' + sumario + '_Anio-' + anio + '_' + marcaTemporal + '.doc';
          const archivoInforme = await carpetaInforme.getFileHandle(nombreInforme, { create: true });
          const escrituraInforme = await archivoInforme.createWritable();
          await escrituraInforme.write(new Blob(['\ufeff', docSource], { type: 'application/msword;charset=utf-8' }));
          await escrituraInforme.close();
          informeFormalGuardado = true;
        } catch (errorInforme) {
          console.error('No se pudo guardar el informe formal en su carpeta:', errorInforme);
          motivoErrorInforme = String(errorInforme?.message || errorInforme || 'error desconocido');
        }
      }

      const nombreRespaldo = fileName.slice(0, -5) + '_Respaldo-' + marcaTemporal + '.json';
      const archivoRespaldo = await carpetaRespaldo.getFileHandle(nombreRespaldo, { create: true });
      const escritura = await archivoRespaldo.createWritable();
      await escritura.write(jsonStr);
      await escritura.close();
      const detalleInforme = informeFormalGuardado
        ? '\nEl informe formal también quedó guardado en “Informe”.'
        : (textoInforme.trim() ? '\nNo se pudo guardar el informe formal: ' + motivoErrorInforme :
          '\nNo se generó un informe formal porque el registro no contiene texto final.');
      const detalleAnexos = '\nVistas fotográficas guardadas: ' + fotosGuardadas + ' de ' +
        (Array.isArray(registro.fotos) ? registro.fotos.length : 0) +
        '\nFotografías originales guardadas: ' + fotosOriginalesGuardadas +
        '\nArchivos de croquis/fondo guardados: ' + croquisGuardados +
        (fondoPlanoGuardado ? ' (incluye fondo de plano).' : '.') +
        (erroresAnexos.length ? '\n\nAdvertencias en anexos:\n' + erroresAnexos.slice(0, 5).join('\n') : '');
      alert('Respaldo guardado y carpetas creadas en:\nAUTO PERITIA / ' + identificadorPericia +
        '\n\nEl archivo JSON quedó en “Respaldo de datos”.' + detalleInforme + detalleAnexos);
      return;
    }

    const file = new File([jsonStr], fileName, { type: 'application/json' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Respaldo individual de pericia',
          text: 'Una sola pericia, con sus datos, fotografías y croquis.'
        });
        return;
      } catch (error) {
        // Si el usuario cancela el menú de compartir, no iniciar una descarga inesperada.
        if (error?.name === 'AbortError') return;
        console.warn('No se pudo compartir la pericia; se intentará descargar el archivo:', error);
      }
    }

    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (error) {
    console.error('Error al exportar la pericia individual:', error);
    const detalle = String(error?.message || error || 'Error desconocido');
    const tipo = String(error?.name || 'Error');
    alert('No se pudo exportar esta pericia. Los datos originales permanecen en la base local.\n\nDetalle técnico: ' + tipo + ' — ' + detalle);
  }
}

// Paquete APX: ZIP sin compresión con manifiesto pequeño y adjuntos binarios separados.
// Así se evita serializar fotografías originales como Base64 dentro de un JSON gigante.
const APX_MIME = 'application/vnd.autoperitia.transfer';
const APX_MANIFEST = 'manifest.json';

function crearTablaCRC32APX() {
  const tabla = new Uint32Array(256);
  for (let n=0;n<256;n++) {
    let c=n;
    for(let k=0;k<8;k++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);
    tabla[n]=c>>>0;
  }
  return tabla;
}
const tablaCRC32APX = crearTablaCRC32APX();

async function calcularCRC32BlobAPX(blob) {
  let crc=0xffffffff;
  const procesar=bytes=>{
    for(let i=0;i<bytes.length;i++) crc=tablaCRC32APX[(crc^bytes[i])&255]^(crc>>>8);
  };
  if (typeof blob.stream === 'function') {
    const lector=blob.stream().getReader();
    try {
      while(true) {
        const parte=await lector.read();
        if(parte.done) break;
        procesar(parte.value);
      }
    } finally {
      try { lector.releaseLock(); } catch (_) {}
    }
  } else {
    procesar(new Uint8Array(await blob.arrayBuffer()));
  }
  return (crc^0xffffffff)>>>0;
}

async function crearArchivoAPX(entradas) {
  const codificador=new TextEncoder();
  const partes=[], centrales=[];
  let desplazamiento=0;
  const fecha=new Date();
  const anio=Math.max(1980,fecha.getFullYear());
  const hora=(fecha.getHours()<<11)|(fecha.getMinutes()<<5)|Math.floor(fecha.getSeconds()/2);
  const dia=((anio-1980)<<9)|((fecha.getMonth()+1)<<5)|fecha.getDate();
  for(const entrada of entradas) {
    const nombre=codificador.encode(entrada.nombre);
    const blob=entrada.blob instanceof Blob?entrada.blob:new Blob([entrada.blob]);
    if(nombre.length>65535||blob.size>0xffffffff||desplazamiento>0xffffffff) {
      throw new Error('El paquete supera los límites del formato APX clásico.');
    }
    const crc=await calcularCRC32BlobAPX(blob);
    const local=new Uint8Array(30+nombre.length);
    const lv=new DataView(local.buffer);
    lv.setUint32(0,0x04034b50,true); lv.setUint16(4,20,true);
    lv.setUint16(6,0x0800,true); lv.setUint16(8,0,true);
    lv.setUint16(10,hora,true); lv.setUint16(12,dia,true);
    lv.setUint32(14,crc,true); lv.setUint32(18,blob.size,true);
    lv.setUint32(22,blob.size,true); lv.setUint16(26,nombre.length,true);
    lv.setUint16(28,0,true); local.set(nombre,30);
    partes.push(local,blob);
    const central=new Uint8Array(46+nombre.length);
    const cv=new DataView(central.buffer);
    cv.setUint32(0,0x02014b50,true); cv.setUint16(4,20,true);
    cv.setUint16(6,20,true); cv.setUint16(8,0x0800,true);
    cv.setUint16(10,0,true); cv.setUint16(12,hora,true);
    cv.setUint16(14,dia,true); cv.setUint32(16,crc,true);
    cv.setUint32(20,blob.size,true); cv.setUint32(24,blob.size,true);
    cv.setUint16(28,nombre.length,true); cv.setUint16(30,0,true);
    cv.setUint16(32,0,true); cv.setUint16(34,0,true);
    cv.setUint16(36,0,true); cv.setUint32(38,0,true);
    cv.setUint32(42,desplazamiento,true); central.set(nombre,46);
    centrales.push(central);
    desplazamiento+=local.length+blob.size;
  }
  if(entradas.length>65535||desplazamiento>0xffffffff) {
    throw new Error('El paquete supera los límites del formato APX clásico.');
  }
  const inicioCentral=desplazamiento;
  let tamanoCentral=0;
  for(const central of centrales){partes.push(central);desplazamiento+=central.length;tamanoCentral+=central.length;}
  const fin=new Uint8Array(22), fv=new DataView(fin.buffer);
  fv.setUint32(0,0x06054b50,true); fv.setUint16(4,0,true);
  fv.setUint16(6,0,true); fv.setUint16(8,entradas.length,true);
  fv.setUint16(10,entradas.length,true); fv.setUint32(12,tamanoCentral,true);
  fv.setUint32(16,inicioCentral,true); fv.setUint16(20,0,true);
  partes.push(fin);
  return new Blob(partes,{type:APX_MIME});
}

async function leerArchivoAPX(file) {
  if(!(file instanceof Blob)||file.size<22) throw new Error('El archivo APX está vacío o incompleto.');
  const colaInicio=Math.max(0,file.size-65557);
  const cola=new Uint8Array(await file.slice(colaInicio).arrayBuffer());
  const vistaCola=new DataView(cola.buffer,cola.byteOffset,cola.byteLength);
  let eocd=-1;
  for(let i=cola.length-22;i>=0;i--) {
    if(vistaCola.getUint32(i,true)===0x06054b50){eocd=i;break;}
  }
  if(eocd<0) throw new Error('No se reconoce el directorio ZIP del paquete APX.');
  const cantidad=vistaCola.getUint16(eocd+10,true);
  const tamanoCentral=vistaCola.getUint32(eocd+12,true);
  const inicioCentral=vistaCola.getUint32(eocd+16,true);
  if(cantidad<1||cantidad===0xffff||tamanoCentral===0xffffffff||inicioCentral===0xffffffff||
     inicioCentral+tamanoCentral>file.size) throw new Error('El paquete APX usa límites ZIP no admitidos o está dañado.');
  const central=new Uint8Array(await file.slice(inicioCentral,inicioCentral+tamanoCentral).arrayBuffer());
  const vista=new DataView(central.buffer,central.byteOffset,central.byteLength);
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const entradas=new Map();
  let pos=0;
  for(let n=0;n<cantidad;n++) {
    if(pos+46>central.length||vista.getUint32(pos,true)!==0x02014b50) {
      throw new Error('El directorio de archivos del paquete APX está dañado.');
    }
    const flags=vista.getUint16(pos+8,true), metodo=vista.getUint16(pos+10,true);
    const comprimido=vista.getUint32(pos+20,true), original=vista.getUint32(pos+24,true);
    const largoNombre=vista.getUint16(pos+28,true), largoExtra=vista.getUint16(pos+30,true);
    const largoComentario=vista.getUint16(pos+32,true), offsetLocal=vista.getUint32(pos+42,true);
    const finNombre=pos+46+largoNombre;
    if(flags&1||metodo!==0||comprimido!==original||original===0xffffffff||offsetLocal===0xffffffff) {
      throw new Error('El paquete APX contiene compresión o cifrado no admitidos. Generá el paquete desde AutoPeritIA actualizado.');
    }
    if(finNombre>central.length) throw new Error('Nombre de archivo APX truncado.');
    const nombre=decoder.decode(central.subarray(pos+46,finNombre));
    if(!nombre||nombre.startsWith('/')||nombre.includes('..')||entradas.has(nombre)) {
      throw new Error('El paquete APX contiene una ruta inválida o duplicada.');
    }
    const local=new DataView(await file.slice(offsetLocal,offsetLocal+30).arrayBuffer());
    if(local.getUint32(0,true)!==0x04034b50) throw new Error('Cabecera de archivo APX inválida.');
    const nombreLocal=local.getUint16(26,true), extraLocal=local.getUint16(28,true);
    const inicioDatos=offsetLocal+30+nombreLocal+extraLocal;
    if(inicioDatos+original>file.size) throw new Error('Un archivo interno del paquete APX está truncado.');
    entradas.set(nombre,file.slice(inicioDatos,inicioDatos+original));
    pos=finNombre+largoExtra+largoComentario;
  }
  if(pos!==central.length) throw new Error('El directorio central APX contiene datos inesperados.');
  const manifiestoBlob=entradas.get(APX_MANIFEST);
  if(!manifiestoBlob) throw new Error('El paquete no contiene manifest.json.');
  let manifiesto;
  try { manifiesto=JSON.parse(await manifiestoBlob.text()); }
  catch (_) { throw new Error('El manifiesto del paquete APX no es un JSON válido.'); }
  return {manifiesto,entradas};
}

async function huellaBlobAPX(blob) {
  if(!window.crypto?.subtle) throw new Error('Se requiere HTTPS para verificar los adjuntos del paquete.');
  const digest=await window.crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

function leerRegistroExportacion(id) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['informes'],'readonly');
    const req=tx.objectStore('informes').get(id);
    req.onsuccess=()=>resolve(req.result||null);
    req.onerror=()=>reject(req.error||new Error('No se pudo leer una pericia para el paquete.'));
    tx.onabort=()=>reject(tx.error||new Error('Se canceló la lectura de la pericia.'));
  });
}

function leerAdjuntosExportacion(id) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['adjuntos'],'readonly');
    const req=tx.objectStore('adjuntos').index('periciaId').getAll(IDBKeyRange.only(String(id)));
    req.onsuccess=()=>resolve(req.result||[]);
    req.onerror=()=>reject(req.error||new Error('No se pudieron leer los adjuntos de la pericia.'));
    tx.onabort=()=>reject(tx.error||new Error('Se canceló la lectura de los adjuntos.'));
  });
}

async function compartirBackupMovil() {
  if(!db) return;
  try {
    const instantanea=await new Promise((resolve,reject)=>{
      const tx=db.transaction(['informes','eliminaciones'],'readonly');
      const manifiesto=[];
      let eliminaciones=[];
      const cursor=tx.objectStore('informes').openCursor();
      const reqEliminaciones=tx.objectStore('eliminaciones').getAll();
      cursor.onsuccess=evento=>{
        const actual=evento.target.result;
        if(!actual)return;
        const registro=actual.value||{};
        manifiesto.push({
          id:actual.primaryKey,actualizadoEn:registro.actualizadoEn??null,
          versionAlmacenamientoAdjuntos:registro.versionAlmacenamientoAdjuntos??null,
          identidadRegistro:registro.identidadRegistro??null
        });
        actual.continue();
      };
      cursor.onerror=()=>{try{tx.abort();}catch(_){} reject(cursor.error||new Error('No se pudo enumerar la base local.'));};
      reqEliminaciones.onsuccess=()=>{eliminaciones=reqEliminaciones.result||[];};
      reqEliminaciones.onerror=()=>{try{tx.abort();}catch(_){} reject(reqEliminaciones.error||new Error('No se pudieron leer las eliminaciones.'));};
      tx.oncomplete=()=>resolve({manifiesto,eliminaciones});
      tx.onerror=()=>reject(tx.error||new Error('No se pudo capturar la instantánea local.'));
      tx.onabort=()=>reject(tx.error||new Error('Se canceló la lectura de la instantánea local.'));
    });
    if(typeof window.autoperitiaNormalizarEliminaciones!=='function') {
      throw new Error('No está disponible el validador de eliminaciones. Actualizá AutoPeritIA.');
    }
    const entradas=[];
    const manifiestoAdjuntos=[];
    let ordenAdjunto=0;
    for(let indice=0;indice<instantanea.manifiesto.length;indice++) {
      const meta=instantanea.manifiesto[indice];
      const registroOriginal=await leerRegistroExportacion(meta.id);
      if(!registroOriginal||
        (registroOriginal.actualizadoEn??null)!==meta.actualizadoEn||
        (registroOriginal.versionAlmacenamientoAdjuntos??null)!==meta.versionAlmacenamientoAdjuntos||
        (registroOriginal.identidadRegistro??null)!==meta.identidadRegistro) {
        throw new Error('La base local cambió durante la preparación. No se generó un paquete posiblemente incompleto.');
      }
      let registro=registroOriginal;
      let adjuntos=await leerAdjuntosExportacion(meta.id);
      const tieneDatosInline=Array.isArray(registro.fotos)&&registro.fotos.some(f=>f?.dataUrl||f?.dataUrlOriginal||f?.blobOriginal);
      if(tieneDatosInline||registro.croquisFijadoDataUrl||registro.fondoPlanoDataUrl) {
        const preparado=await window.AutoPeritIAAdjuntosLocales.prepararRegistroParaPersistencia(
          registro,{liberarDataUrlOrigen:true}
        );
        registro=preparado.registro;
        const porClave=new Map(adjuntos.map(a=>[String(a.clave),a]));
        preparado.adjuntos.forEach(a=>porClave.set(String(a.clave),a));
        adjuntos=Array.from(porClave.values());
      }
      // Exportar solo los binarios realmente referenciados por el expediente.
      // Evita arrastrar adjuntos huérfanos de fotografías ya eliminadas.
      const clavesReferenciadas=new Set();
      (registro.fotos||[]).forEach(foto=>{
        Object.values(foto?.referenciasAdjuntos||{}).forEach(clave=>{
          if(typeof clave==='string'&&clave)clavesReferenciadas.add(clave);
        });
      });
      Object.values(registro.referenciasAdjuntos||{}).forEach(clave=>{
        if(typeof clave==='string'&&clave)clavesReferenciadas.add(clave);
      });
      adjuntos=adjuntos.filter(adjunto=>clavesReferenciadas.has(String(adjunto.clave)));
      const clavesDisponibles=new Set(adjuntos.map(adjunto=>String(adjunto.clave)));
      const referenciasFaltantes=[...clavesReferenciadas].filter(clave=>!clavesDisponibles.has(clave));
      if(referenciasFaltantes.length) {
        throw new Error('La pericia '+String(registro.numInforme||registro.id)+' tiene '+referenciasFaltantes.length+
          ' adjunto(s) referenciado(s) que no están disponibles. No se generó una transferencia incompleta.');
      }
      if(!registro.identidadRegistro) registro.identidadRegistro=obtenerIdentidadLegadaPericia(registro)||String(registro.id);
      if(!registro.versionAlmacenamientoAdjuntos) registro.versionAlmacenamientoAdjuntos=1;
      if(!registro.referenciasAdjuntos) registro.referenciasAdjuntos={version:1};
      const huella=await calcularHuellaSHA256(JSON.stringify(proyectarRegistroParaIntegridad(registro)));
      const manifiestoRegistro=[];
      for(const adjunto of adjuntos) {
        if(!(adjunto?.blob instanceof Blob)||!adjunto.clave||!adjunto.rol||!adjunto.elementoId) {
          throw new Error('Falta un archivo binario asociado a la pericia '+String(registro.numInforme||registro.id)+'.');
        }
        const ruta='adjuntos/'+String(ordenAdjunto++).padStart(8,'0')+'.bin';
        const descriptor={
          ruta,clave:String(adjunto.clave),periciaId:String(adjunto.periciaId),
          rol:String(adjunto.rol),elementoId:String(adjunto.elementoId),
          mimeType:String(adjunto.mimeType||adjunto.blob.type||'application/octet-stream'),
          tamano:Number(adjunto.tamano)||adjunto.blob.size,
          sha256:String(adjunto.sha256||'').toLowerCase(),
          actualizadoEn:Number(adjunto.actualizadoEn)||Date.now()
        };
        if(!descriptor.sha256) throw new Error('Un adjunto no tiene huella SHA-256. No se generó el paquete.');
        manifiestoAdjuntos.push(descriptor);
        manifiestoRegistro.push({
          rol:descriptor.rol,elementoId:descriptor.elementoId,
          mimeType:descriptor.mimeType,tamano:descriptor.tamano,sha256:descriptor.sha256
        });
        entradas.push({nombre:ruta,blob:adjunto.blob});
      }
      registro._integridad={
        version:2,algoritmo:'SHA-256',huella,
        registroId:String(registro.id),
        identidadRegistro:String(registro.identidadRegistro||''),
        claveExpediente:obtenerClaveNaturalPericia(registro),
        adjuntos:manifiestoRegistro
      };
      // No se incluyen Data URL ni bytes binarios en el manifiesto.
      if(Array.isArray(registro.fotos)) {
        registro.fotos=registro.fotos.map(foto=>{
          const copia={...foto};
          delete copia.dataUrl; delete copia.dataUrlOriginal; delete copia.blobOriginal;
          return copia;
        });
      }
      delete registro.croquisFijadoDataUrl; delete registro.fondoPlanoDataUrl;
      instantanea.manifiesto[indice]._registroPaquete=registro;
    }
    // Verificación final de la instantánea: no se exporta si el operador modificó
    // expedientes o eliminaciones mientras se armaba el paquete.
    const estadoFinal=await new Promise((resolve,reject)=>{
      const tx=db.transaction(['informes','eliminaciones'],'readonly');
      const manifiesto=[]; let eliminaciones=[];
      const cursor=tx.objectStore('informes').openCursor();
      const reqEliminaciones=tx.objectStore('eliminaciones').getAll();
      cursor.onsuccess=evento=>{
        const actual=evento.target.result;
        if(!actual)return;
        const registro=actual.value||{};
        manifiesto.push({
          id:actual.primaryKey,actualizadoEn:registro.actualizadoEn??null,
          versionAlmacenamientoAdjuntos:registro.versionAlmacenamientoAdjuntos??null,
          identidadRegistro:registro.identidadRegistro??null
        });
        actual.continue();
      };
      cursor.onerror=()=>{try{tx.abort();}catch(_){} reject(cursor.error||new Error('No se pudo verificar la instantánea final.'));};
      reqEliminaciones.onsuccess=()=>{eliminaciones=reqEliminaciones.result||[];};
      reqEliminaciones.onerror=()=>{try{tx.abort();}catch(_){} reject(reqEliminaciones.error||new Error('No se pudieron verificar las eliminaciones.'));};
      tx.oncomplete=()=>resolve({manifiesto,eliminaciones});
      tx.onerror=()=>reject(tx.error||new Error('Falló la verificación final.'));
    });
    const mismaInstantanea=estadoFinal.manifiesto.length===instantanea.manifiesto.length&&
      estadoFinal.manifiesto.every((meta,indice)=>{
        const inicial=instantanea.manifiesto[indice];
        return inicial&&String(meta.id)===String(inicial.id)&&
          meta.actualizadoEn===inicial.actualizadoEn&&
          meta.versionAlmacenamientoAdjuntos===inicial.versionAlmacenamientoAdjuntos&&
          meta.identidadRegistro===inicial.identidadRegistro;
      })&&JSON.stringify(estadoFinal.eliminaciones)===JSON.stringify(instantanea.eliminaciones);
    if(!mismaInstantanea) throw new Error('La base local cambió durante la exportación. No se generó un paquete inconsistente; volvé a intentarlo.');
    const registros=instantanea.manifiesto.map(m=>m._registroPaquete);
    const eliminadas=window.autoperitiaNormalizarEliminaciones(instantanea.eliminaciones);
    const manifiesto={
      aplicacion:'AutoPeritIA',tipo:'transferencia-dispositivos',version:2,
      formato:'APX-1',cantidad:registros.length,informes:registros,
      eliminadas,adjuntos:manifiestoAdjuntos
    };
    entradas.unshift({nombre:APX_MANIFEST,blob:new Blob([JSON.stringify(manifiesto)],{type:'application/json'})});
    const archivo=await crearArchivoAPX(entradas);
    const nombre='AutoPeritIA_Transferencia_'+new Date().toISOString().slice(0,10)+'.apx';
    const file=new File([archivo],nombre,{type:APX_MIME});
    if(navigator.canShare&&navigator.canShare({files:[file]})) {
      try { await navigator.share({files:[file],title:'AutoPeritIA · Transferencia',text:'Paquete de transferencia con informe y fotografías originales separados.'}); return; }
      catch(e) {}
    }
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.href=url; link.download=nombre;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  } catch(error) {
    console.error('Error al crear el paquete de transferencia:',error);
    alert('No se pudo crear el paquete APX. Los datos originales permanecen en la base local. '+(error?.message||'Error desconocido.'));
  }
}

// Preparación temporal de importaciones grandes. Cada registro se persiste
// por separado junto con sus Blob; nunca se acumula el respaldo completo en RAM.
function crearIdSesionImportacion() {
  if (window.crypto?.randomUUID) return 'import-' + window.crypto.randomUUID();
  return 'import-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

function guardarPaqueteImportacionTemporal(sesion, orden, paquete) {
  return new Promise((resolve, reject) => {
    if (!db?.objectStoreNames?.contains('importacionTemporal')) {
      reject(new Error('El almacenamiento temporal de importación no está disponible. Actualizá AutoPeritIA y volvé a intentar.'));
      return;
    }
    if (!sesion || !Number.isSafeInteger(orden) || orden < 0 || !paquete?.registro?.id) {
      reject(new Error('El paquete temporal de importación no tiene una sesión, orden o registro válido.'));
      return;
    }
    let tx;
    try {
      tx = db.transaction(['importacionTemporal'], 'readwrite');
      tx.objectStore('importacionTemporal').put({
        clave: String(sesion) + ':' + String(orden).padStart(12, '0'),
        sesion: String(sesion),
        orden,
        creadoEn: Date.now(),
        registro: paquete.registro,
        adjuntos: Array.isArray(paquete.adjuntos) ? paquete.adjuntos : [],
        firma: String(paquete.firma || '')
      });
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('No se pudo guardar una pericia en la preparación temporal.'));
    tx.onabort = () => reject(tx.error || new Error('Se canceló la preparación temporal de la importación.'));
  });
}

function eliminarSesionImportacionTemporal(sesion) {
  return new Promise((resolve, reject) => {
    if (!db?.objectStoreNames?.contains('importacionTemporal')) {
      resolve(true);
      return;
    }
    let tx;
    try {
      tx = db.transaction(['importacionTemporal'], 'readwrite');
      const indice = tx.objectStore('importacionTemporal').index('sesion');
      const cursorRequest = indice.openCursor(IDBKeyRange.only(String(sesion)));
      cursorRequest.onsuccess = evento => {
        const cursor = evento.target.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      cursorRequest.onerror = () => {
        try { tx.abort(); } catch (_) {}
      };
    } catch (error) {
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('No se pudo limpiar la preparación temporal.'));
    tx.onabort = () => reject(tx.error || new Error('Se canceló la limpieza de la preparación temporal.'));
  });
}

// Lector incremental de respaldos. Conserva en memoria únicamente el registro
// actual; admite arrays históricos y envoltorios con informes/eliminadas.
async function procesarJSONProgresivo(file, alLeerRegistro) {
  if (!file || typeof alLeerRegistro !== 'function') {
    throw new Error('Falta el archivo o el procesador de registros.');
  }
  const tamanoBloque = 1024 * 1024;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '';
  let posicion = 0;
  let terminado = false;
  let lector = null;
  let desplazamiento = 0;

  if (typeof file.stream === 'function') {
    lector = file.stream().getReader();
  }

  async function cargarMas() {
    if (terminado) return false;
    let texto = '';
    if (lector) {
      const resultado = await lector.read();
      if (resultado.done) {
        texto = decoder.decode();
        terminado = true;
      } else {
        texto = decoder.decode(resultado.value, { stream: true });
      }
    } else {
      if (desplazamiento >= file.size) {
        texto = decoder.decode();
        terminado = true;
      } else {
        const fragmento = await file.slice(desplazamiento, desplazamiento + tamanoBloque).arrayBuffer();
        desplazamiento += fragmento.byteLength;
        texto = decoder.decode(fragmento, { stream: desplazamiento < file.size });
        if (desplazamiento >= file.size) {
          texto += decoder.decode();
          terminado = true;
        }
      }
    }
    if (posicion) {
      buffer = buffer.slice(posicion);
      posicion = 0;
    }
    buffer += texto;
    return buffer.length > 0 || !terminado;
  }

  async function caracter() {
    while (posicion >= buffer.length) {
      if (!(await cargarMas())) return '';
    }
    return buffer[posicion++];
  }

  async function noEspacio() {
    let c;
    do { c = await caracter(); } while (c && /\s/.test(c));
    return c;
  }

  async function valorCrudo(primerCaracter) {
    let salida = primerCaracter || await noEspacio();
    if (!salida) throw new Error('El JSON terminó antes de completar un valor.');
    const apertura = salida === '{' || salida === '[';
    if (apertura) {
      let profundidad = 1;
      let dentroCadena = false;
      let escape = false;
      while (profundidad > 0) {
        const c = await caracter();
        if (!c) throw new Error('El JSON terminó dentro de un objeto o array.');
        salida += c;
        if (dentroCadena) {
          if (escape) escape = false;
          else if (c === '\\') escape = true;
          else if (c === '"') dentroCadena = false;
        } else if (c === '"') {
          dentroCadena = true;
        } else if (c === '{' || c === '[') {
          profundidad++;
        } else if (c === '}' || c === ']') {
          profundidad--;
        }
      }
      return salida;
    }
    if (salida === '"') {
      let escape = false;
      while (true) {
        const c = await caracter();
        if (!c) throw new Error('El JSON terminó dentro de una cadena.');
        salida += c;
        if (escape) escape = false;
        else if (c === '\\') escape = true;
        else if (c === '"') return salida;
      }
    }
    while (true) {
      const c = await caracter();
      if (!c) return salida;
      if (c === ',' || c === ']' || c === '}' || /\s/.test(c)) {
        posicion--;
        return salida;
      }
      salida += c;
    }
  }

  async function leerArray(primerCaracter, callback) {
    let c = primerCaracter || await noEspacio();
    if (c !== '[') throw new Error('Se esperaba un array JSON.');
    let cantidad = 0;
    c = await noEspacio();
    if (c === ']') return cantidad;
    while (c) {
      const crudo = await valorCrudo(c);
      const registro = JSON.parse(crudo);
      await callback(registro, cantidad);
      cantidad++;
      c = await noEspacio();
      if (c === ']') return cantidad;
      if (c !== ',') throw new Error('Separador inválido entre registros del JSON.');
      c = await noEspacio();
      if (c === ']') throw new Error('El array JSON contiene una coma final no válida.');
    }
    throw new Error('El JSON terminó antes de cerrar el array.');
  }

  const primero = await noEspacio();
  let cantidad = 0;
  let eliminadas = [];
  const metadatos = {};
  let tieneInformes = false;
  if (primero === '[') {
    cantidad = await leerArray(primero, async (registro, indice) => alLeerRegistro(registro, indice));
  } else if (primero === '{') {
    let c = await noEspacio();
    if (c === '}') throw new Error('El respaldo está vacío.');
    while (c) {
      if (c !== '"') throw new Error('Clave inválida en el objeto JSON de respaldo.');
      const clave = JSON.parse(await valorCrudo(c));
      if (await noEspacio() !== ':') throw new Error('Falta el separador de una propiedad JSON.');
      const inicioValor = await noEspacio();
      if (clave === 'informes') {
        if (tieneInformes) throw new Error('El respaldo contiene más de una lista de informes.');
        tieneInformes = true;
        cantidad = await leerArray(inicioValor, async (registro, indice) => alLeerRegistro(registro, indice));
      } else {
        const crudo = await valorCrudo(inicioValor);
        const valor = JSON.parse(crudo);
        if (clave === 'eliminadas') {
          if (!Array.isArray(valor)) throw new Error('La lista de eliminaciones no tiene un formato válido.');
          eliminadas = valor;
        } else {
          metadatos[clave] = valor;
        }
      }
      c = await noEspacio();
      if (c === '}') break;
      if (c !== ',') throw new Error('Separador inválido entre propiedades del respaldo.');
      c = await noEspacio();
      if (c === '}') throw new Error('El objeto JSON contiene una coma final no válida.');
    }
    if (!tieneInformes) {
      throw new Error('El objeto no contiene una lista de informes reconocible.');
    }
    if (metadatos.cantidad != null && Number(metadatos.cantidad) !== cantidad) {
      throw new Error('La cantidad declarada no coincide con los registros del respaldo.');
    }
  } else {
    throw new Error('El respaldo debe comenzar con un array o un objeto JSON.');
  }

  const sobrante = await noEspacio();
  if (sobrante) throw new Error('El archivo contiene contenido adicional después del JSON.');
  if (lector) {
    try { await lector.cancel(); } catch (_) {}
  }
  return { cantidad, eliminadas, metadatos };
}

async function leerJSONDesdeArchivo(file) {
  // Response.json() delega el parseo al lector nativo del navegador y evita
  // crear una cadena UTF-16 gigante con FileReader.readAsText antes de JSON.parse.
  if (typeof Response === 'function' && typeof Blob !== 'undefined' && file instanceof Blob) {
    return await new Response(file).json();
  }
  return await new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = evento => {
      try { resolve(JSON.parse(evento.target.result)); }
      catch (error) { reject(error); }
    };
    lector.onerror = () => reject(lector.error || new Error('No se pudo leer el archivo JSON.'));
    lector.readAsText(file);
  });
}

async function importarBackupJSON(event) {
  const completar = resultado => {
    if (typeof event?.onComplete === 'function') event.onComplete(resultado);
  };
  const file = event.target.files?.[0];
  if (!file) {
    completar({ ok: false, error: 'No se seleccionó ningún archivo.' });
    return;
  }
  if (!db) {
    const mensaje = 'La base de datos local todavía no está disponible.';
    if (!event.silent) alert(mensaje);
    event.target.value = '';
    completar({ ok: false, error: mensaje });
    return;
  }

  const esArchivoAPX = String(file.name || '').toLowerCase().endsWith('.apx') ||
    (file.size >= 4 && new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true) === 0x04034b50);
  if (esArchivoAPX && !db.objectStoreNames?.contains('importacionTemporal')) {
    const mensaje = 'Esta versión de la base local no tiene el área temporal necesaria para importar paquetes APX. Actualizá AutoPeritIA y volvé a abrir la aplicación; no se modificó ninguna pericia.';
    if (!event.silent) alert(mensaje);
    event.target.value = '';
    completar({ ok: false, error: mensaje });
    return;
  }
  if (!esArchivoAPX && event.preparsedData === undefined && file.size > 64 * 1024 * 1024) {
    const mensaje = 'Este respaldo JSON supera 64 MB y puede agotar la memoria del navegador. No se importó. Generá un paquete .APX desde el móvil actualizado.';
    if (!event.silent) alert(mensaje);
    event.target.value = '';
    completar({ ok: false, error: mensaje });
    return;
  }

  let datos = [];
  let registrosVerificados = 0;
  let registrosHeredados = 0;
  let registrosOmitidosPorEliminacion = 0;
  let registrosRecreadosPorEliminacion = 0;
  let esTransferenciaDispositivos = false;
  let restauracionAPXPreparada = false;
  let eliminacionesTransferidas = [];
  let sesionImportacionTemporal = null;
  const usarStagingTemporal = event.preparsedData === undefined &&
    typeof Blob !== 'undefined' && file instanceof Blob &&
    db.objectStoreNames?.contains('importacionTemporal');
  const limpiarStaging = async () => {
    if (!sesionImportacionTemporal) return;
    const sesion = sesionImportacionTemporal;
    sesionImportacionTemporal = null;
    try { await eliminarSesionImportacionTemporal(sesion); }
    catch (error) { console.error('No se pudo limpiar el staging de importación:', error); }
  };
  let metadatosRespaldo = {};
  try {
    if (usarStagingTemporal) {
      sesionImportacionTemporal = crearIdSesionImportacion();
      const nombreArchivo = String(file.name || '').toLowerCase();
      const pareceAPX = nombreArchivo.endsWith('.apx') ||
        (file.size >= 4 && new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true) === 0x04034b50);
      if (pareceAPX) {
        const paqueteAPX = await leerArchivoAPX(file);
        const manifiesto = paqueteAPX.manifiesto;
        const esTransferenciaAPX = manifiesto?.tipo === 'transferencia-dispositivos' &&
          Array.isArray(manifiesto.eliminadas);
        const esPericiaIndividualAPX = manifiesto?.tipo === 'respaldo-pericia-individual' &&
          Array.isArray(manifiesto.informes) && manifiesto.informes.length === 1;
        if (!(manifiesto?.aplicacion === 'AutoPeritIA' &&
              (esTransferenciaAPX || esPericiaIndividualAPX) &&
              Number(manifiesto.version) === 2 && manifiesto.formato === 'APX-1' &&
              Array.isArray(manifiesto.informes) && Array.isArray(manifiesto.adjuntos))) {
          throw new Error('El archivo ZIP no es un paquete APX válido. El ZIP antiguo que contiene un JSON Base64 debe volver a generarse desde AutoPeritIA actualizado.');
        }
        if (Number(manifiesto.cantidad) !== manifiesto.informes.length) {
          throw new Error('La cantidad declarada no coincide con los registros del paquete APX.');
        }
        if (paqueteAPX.entradas.size !== manifiesto.adjuntos.length + 1) {
          throw new Error('El paquete APX contiene archivos faltantes o elementos no declarados.');
        }
        const idsInformesAPX = new Set(manifiesto.informes.map(registro=>String(registro?.id??'')));
        const clavesAdjuntosAPX = new Set();
        const rutasAdjuntosAPX = new Set();
        const adjuntosPorPericia = new Map();
        for (const descriptor of manifiesto.adjuntos) {
          if (!descriptor || typeof descriptor.ruta !== 'string' ||
              typeof descriptor.clave !== 'string' || typeof descriptor.periciaId !== 'string' ||
              typeof descriptor.rol !== 'string' || typeof descriptor.elementoId !== 'string' ||
              !/^image\/(?:jpeg|png|webp)$/i.test(String(descriptor.mimeType||'')) ||
              !Number.isSafeInteger(Number(descriptor.tamano)) || Number(descriptor.tamano) <= 0 ||
              !/^adjuntos\/[0-9]{8}\.bin$/.test(descriptor.ruta) ||
              !/^[a-f0-9]{64}$/i.test(String(descriptor.sha256 || '')) ||
              !idsInformesAPX.has(descriptor.periciaId) ||
              clavesAdjuntosAPX.has(descriptor.clave) || rutasAdjuntosAPX.has(descriptor.ruta)) {
            throw new Error('El manifiesto contiene un adjunto con metadatos inválidos, duplicados o sin expediente.');
          }
          clavesAdjuntosAPX.add(descriptor.clave);
          rutasAdjuntosAPX.add(descriptor.ruta);
          const blob = paqueteAPX.entradas.get(descriptor.ruta);
          if (!blob || blob.size !== Number(descriptor.tamano)) {
            throw new Error('Falta un archivo binario o su tamaño no coincide: ' + descriptor.ruta);
          }
          const huella = await huellaBlobAPX(blob);
          if (huella.toLowerCase() !== descriptor.sha256.toLowerCase()) {
            throw new Error('La huella SHA-256 no coincide para ' + descriptor.ruta + '. El paquete pudo dañarse.');
          }
          const adjunto = {
            clave: descriptor.clave,
            periciaId: descriptor.periciaId,
            rol: descriptor.rol,
            elementoId: descriptor.elementoId,
            mimeType: descriptor.mimeType,
            tamano: Number(descriptor.tamano),
            sha256: descriptor.sha256.toLowerCase(),
            actualizadoEn: Number(descriptor.actualizadoEn) || Date.now(),
            blob
          };
          if (!adjuntosPorPericia.has(adjunto.periciaId)) adjuntosPorPericia.set(adjunto.periciaId, []);
          adjuntosPorPericia.get(adjunto.periciaId).push(adjunto);
        }
        const paquetesAPX = [];
        for (let orden=0; orden<manifiesto.informes.length; orden++) {
          const registroSellado = manifiesto.informes[orden];
          if (!validarEstructuraRegistroPericia(registroSellado)) {
            throw new Error('El registro ' + (orden+1) + ' no tiene una estructura válida.');
          }
          if ((registroSellado.fotos||[]).some(foto=>foto?.dataUrl||foto?.dataUrlOriginal||foto?.blobOriginal)) {
            throw new Error('El manifiesto APX contiene imágenes Base64 incrustadas. El paquete no usa el formato binario esperado.');
          }
          const resultado = await verificarSelloIntegridadPericia(registroSellado);
          if (!resultado.verificado || resultado.version !== 2) {
            throw new Error('El registro ' + (orden+1) + ' no tiene un sello de integridad APX v2 válido.');
          }
          const adjuntos = adjuntosPorPericia.get(String(resultado.registro.id)) || [];
          const clavesReferenciadas=new Set();
          (resultado.registro.fotos||[]).forEach(foto=>{
            Object.values(foto?.referenciasAdjuntos||{}).forEach(clave=>{
              if(typeof clave==='string'&&clave)clavesReferenciadas.add(clave);
            });
          });
          Object.values(resultado.registro.referenciasAdjuntos||{}).forEach(clave=>{
            if(typeof clave==='string'&&clave)clavesReferenciadas.add(clave);
          });
          const clavesIncluidas=new Set(adjuntos.map(adjunto=>String(adjunto.clave)));
          if(clavesReferenciadas.size!==clavesIncluidas.size ||
             [...clavesReferenciadas].some(clave=>!clavesIncluidas.has(clave))) {
            throw new Error('Las referencias de fotografías del registro '+String(resultado.registro.id)+
              ' no coinciden con los archivos del paquete APX.');
          }
          const paquete = {registro:resultado.registro,adjuntos};
          verificarManifiestoAdjuntos(resultado.sello,paquete);
          paquete.firma = obtenerFirmaPericia(paquete.registro);
          paquetesAPX.push({registro:paquete.registro,paquete,orden});
          registrosVerificados++;
          if (orden % 2 === 1) await new Promise(resolve=>setTimeout(resolve,0));
        }
        if (esPericiaIndividualAPX) {
          if (typeof window.autoperitiaPrepararRegistrosRestauracion !== 'function') {
            throw new Error('No está disponible la protección de identidades eliminadas. Actualizá AutoPeritIA antes de importar.');
          }
          const preparacion=await window.autoperitiaPrepararRegistrosRestauracion(paquetesAPX.map(item=>item.registro));
          if(!preparacion||!Array.isArray(preparacion.registros)) {
            throw new Error('No se pudo aplicar la protección de identidades eliminadas. No se importó la pericia.');
          }
          registrosOmitidosPorEliminacion=Number(preparacion.omitidos)||0;
          registrosRecreadosPorEliminacion=Number(preparacion.recreados)||0;
          for(let indice=0;indice<preparacion.registros.length;indice++) {
            const registroPreparado=preparacion.registros[indice];
            const original=paquetesAPX.find(item=>String(item.registro.id)===String(registroPreparado.id)) ||
              (paquetesAPX.length===1?paquetesAPX[0]:null);
            if(!original) throw new Error('No se pudo asociar el registro restaurado con sus fotografías originales.');
            let paquete=original.paquete;
            if(String(paquete.registro.id)!==String(registroPreparado.id)) {
              paquete=window.AutoPeritIAAdjuntosLocales.reubicarRegistroPreparado(paquete,registroPreparado.id);
              paquete.registro={
                ...paquete.registro,
                ...registroPreparado,
                fotos:paquete.registro.fotos,
                referenciasAdjuntos:paquete.registro.referenciasAdjuntos
              };
            } else {
              paquete.registro=registroPreparado;
            }
            paquete.firma=obtenerFirmaPericia(paquete.registro);
            paquete.registro._ordenImportacionTemporal=indice;
            await guardarPaqueteImportacionTemporal(sesionImportacionTemporal,indice,paquete);
            datos.push({...paquete.registro,_ordenImportacionTemporal:indice});
          }
          restauracionAPXPreparada=true;
        } else {
          for(const item of paquetesAPX) {
            item.paquete.registro._ordenImportacionTemporal=item.orden;
            await guardarPaqueteImportacionTemporal(sesionImportacionTemporal,item.orden,item.paquete);
            datos.push({...item.paquete.registro,_ordenImportacionTemporal:item.orden});
          }
          eliminacionesTransferidas=window.autoperitiaNormalizarEliminaciones(manifiesto.eliminadas);
          esTransferenciaDispositivos=true;
        }
        metadatosRespaldo = {aplicacion:manifiesto.aplicacion,tipo:manifiesto.tipo,version:manifiesto.version};
        if (adjuntosPorPericia.size > manifiesto.informes.length) {
          throw new Error('El paquete contiene adjuntos sin una pericia asociada.');
        }
        metadatosRespaldo = {aplicacion:manifiesto.aplicacion,tipo:manifiesto.tipo,version:manifiesto.version};
        eliminacionesTransferidas = window.autoperitiaNormalizarEliminaciones(manifiesto.eliminadas);
        esTransferenciaDispositivos = true;
      } else {
        const LIMITE_JSON_LEGADO = 64 * 1024 * 1024;
        if (file.size > LIMITE_JSON_LEGADO) {
          throw new Error('Este respaldo JSON pesa ' + (file.size/1048576).toFixed(1) +
            ' MB y contiene fotografías codificadas en Base64. Para evitar que el navegador se quede sin memoria, no se importó. Abrí AutoPeritIA actualizado en el móvil y generá el nuevo archivo de transferencia .APX.');
        }
        const resultadoLectura = await procesarJSONProgresivo(file, async (registroOriginal, orden) => {
          if (!validarEstructuraRegistroPericia(registroOriginal)) {
            throw new Error('El registro ' + (orden + 1) + ' no tiene una estructura válida.');
          }
          let registro = registroOriginal;
          let selloV2 = null;
          if (registroOriginal?._integridad) {
            const resultado = await verificarSelloIntegridadPericia(registroOriginal);
            registro = resultado.registro;
            if (resultado.version === 2) selloV2 = resultado.sello;
            registrosVerificados++;
          } else {
            registrosHeredados++;
          }
          const firma = obtenerFirmaPericia(registro);
          const paquete = await window.AutoPeritIAAdjuntosLocales.prepararRegistroParaPersistencia(
            registro, { liberarDataUrlOrigen: true }
          );
          if (selloV2) verificarManifiestoAdjuntos(selloV2, paquete);
          paquete.firma = firma;
          paquete.registro._ordenImportacionTemporal = orden;
          await guardarPaqueteImportacionTemporal(sesionImportacionTemporal, orden, paquete);
          datos.push({ ...paquete.registro, _ordenImportacionTemporal: orden });
        });
        metadatosRespaldo = resultadoLectura.metadatos || {};
        if (Object.keys(metadatosRespaldo).length) {
          if (!(metadatosRespaldo.aplicacion === 'AutoPeritIA' &&
                metadatosRespaldo.tipo === 'transferencia-dispositivos' &&
                Number(metadatosRespaldo.version) === 1 &&
                Array.isArray(resultadoLectura.eliminadas))) {
            throw new Error('El formato del respaldo no es compatible con esta versión.');
          }
          if (typeof window.autoperitiaNormalizarEliminaciones !== 'function') {
            throw new Error('No está disponible el validador de eliminaciones. Actualizá AutoPeritIA en ambos dispositivos.');
          }
          eliminacionesTransferidas = window.autoperitiaNormalizarEliminaciones(resultadoLectura.eliminadas);
          esTransferenciaDispositivos = true;
        }
        if (metadatosRespaldo.cantidad != null && Number(metadatosRespaldo.cantidad) !== datos.length) {
          throw new Error('La cantidad declarada no coincide con los registros del respaldo.');
        }
      }
    } else {
      // Restauraciones internas (p. ej. Drive) pueden entregar el objeto ya parseado.
      datos = event.preparsedData !== undefined
        ? event.preparsedData
        : await leerJSONDesdeArchivo(file);
      if (!Array.isArray(datos) && datos && typeof datos === 'object' &&
          datos.aplicacion === 'AutoPeritIA' &&
          datos.tipo === 'transferencia-dispositivos' &&
          Number(datos.version) === 1 &&
          Array.isArray(datos.informes) &&
          Array.isArray(datos.eliminadas)) {
        if (datos.cantidad != null && Number(datos.cantidad) !== datos.informes.length) {
          throw new Error('La cantidad declarada no coincide con los registros transferidos.');
        }
        if (typeof window.autoperitiaNormalizarEliminaciones !== 'function') {
          throw new Error('No está disponible el validador de eliminaciones. Actualizá AutoPeritIA en ambos dispositivos.');
        }
        eliminacionesTransferidas = window.autoperitiaNormalizarEliminaciones(datos.eliminadas);
        datos = datos.informes;
        esTransferenciaDispositivos = true;
      }
      const estructuraValida = Array.isArray(datos) &&
        datos.every(validarEstructuraRegistroPericia);
      if (!estructuraValida) {
        const mensaje = 'El respaldo no tiene una estructura válida. No se importó ningún informe.';
        if (!event.silent) alert(mensaje);
        event.target.value = '';
        completar({ ok: false, error: mensaje });
        return;
      }
    }
  } catch (err) {
    await limpiarStaging();
    const mensaje = 'Archivo de respaldo inválido. ' + (err?.message || 'No se importó ningún informe.');
    if (!event.silent) alert(mensaje);
    event.target.value = '';
    completar({ ok: false, error: mensaje });
    return;
  }

    let paquetesImportacion = new Map();
    try {
      if (!usarStagingTemporal) {
        const registrosListos = [];
        const sellosV2 = new Map();
        for (const registroOriginal of datos) {
          if (registroOriginal?._integridad) {
            const resultado = await verificarSelloIntegridadPericia(registroOriginal);
            registrosListos.push(resultado.registro);
            if (resultado.version === 2) sellosV2.set(String(resultado.registro.id), resultado.sello);
            registrosVerificados++;
          } else {
            registrosListos.push(registroOriginal);
            registrosHeredados++;
          }
        }
        datos = registrosListos;
      }
      if (!esTransferenciaDispositivos && !restauracionAPXPreparada &&
          typeof window.autoperitiaPrepararRegistrosRestauracion === 'function') {
        const preparacion = await window.autoperitiaPrepararRegistrosRestauracion(datos);
        if (!preparacion || !Array.isArray(preparacion.registros)) {
          throw new Error('No se pudo aplicar la protección de identidades eliminadas. No se importó el respaldo.');
        }
        datos = preparacion.registros;
        registrosOmitidosPorEliminacion = Number(preparacion.omitidos) || 0;
        registrosRecreadosPorEliminacion = Number(preparacion.recreados) || 0;
      }
      if (!usarStagingTemporal) {
        for (let indice = 0; indice < datos.length; indice++) {
          const registro = datos[indice];
          const firma = obtenerFirmaPericia(registro);
          const paquete = await window.AutoPeritIAAdjuntosLocales.prepararRegistroParaPersistencia(
            registro, { liberarDataUrlOrigen: true }
          );
          paquete.firma = firma;
          paquetesImportacion.set(String(registro.id), paquete);
          datos[indice] = paquete.registro;
        }
      }
    } catch (errorIntegridad) {
      paquetesImportacion.clear();
      await limpiarStaging();
      console.error('Falló la verificación de integridad del respaldo:', errorIntegridad);
      const mensaje = 'No se importó ningún registro. Falló la verificación de integridad: ' +
        (errorIntegridad?.message || 'sello inválido.');
      if (!event.silent) alert(mensaje);
      event.target.value = '';
      completar({ ok: false, error: mensaje });
      return;
    }

    let importados = 0;
    let actualizados = 0;
    let conflictos = 0;
    let eliminadosPorSincronizacion = 0;
    let errorTransaccion = null;
    try {
      // Todas las importaciones consultan las marcas de eliminación dentro de
      // la misma transacción que incorpora registros. Esto cierra la ventana
      // entre la preparación del respaldo y la escritura efectiva en IndexedDB.
      const tx = db.transaction(usarStagingTemporal ? ["informes", "eliminaciones", "adjuntos", "importacionTemporal"] : ["informes", "eliminaciones", "adjuntos"], "readwrite");
      const store = tx.objectStore("informes");
      // Recorrer los registros existentes uno por vez y conservar solo metadatos
      // necesarios para identidad/conflictos. getAll() copiaba a RAM todos los
      // informes históricos, incluidos Data URL de fotografías de bases legadas,
      // aunque se importara un único JSON desde el celular.
      const reqExistentes = store.openCursor();
      let existentes = null;
      let eliminacionesLocales = null;
      let consultasCompletas = false;

      const identidadDe = registro => String(
        registro?.identidadRegistro ||
        (typeof obtenerIdentidadLegadaPericia === 'function'
          ? obtenerIdentidadLegadaPericia(registro)
          : '') ||
        registro?.id ||
        ''
      ).trim();

      const aplicarImportacion = () => {
        if (consultasCompletas || existentes === null || eliminacionesLocales === null) return;
        consultasCompletas = true;
        try {
          let datosAImportar = datos;
          const marcasEntrada = [
            ...(eliminacionesLocales || []),
            ...(esTransferenciaDispositivos ? eliminacionesTransferidas : [])
          ];
          let tombstones = [];
          if (typeof window.autoperitiaNormalizarEliminaciones === 'function') {
            tombstones = window.autoperitiaNormalizarEliminaciones(marcasEntrada);
          } else if (marcasEntrada.length || esTransferenciaDispositivos) {
            throw new Error('No está disponible el validador de eliminaciones. No se aplicaron cambios.');
          }
          const identidadesEliminadas = new Set(tombstones.map(item => item.identidadRegistro));
          if (esTransferenciaDispositivos) {
            const identidadAbierta = String(identidadPericiaActual || '').trim();
            const idAbierto = informeActualId == null ? '' : String(informeActualId);
            const abiertaFueEliminada = (identidadAbierta && identidadesEliminadas.has(identidadAbierta)) ||
              existentes.some(registro =>
                idAbierto && String(registro.id) === idAbierto &&
                identidadesEliminadas.has(identidadDe(registro))
              );
            if (abiertaFueEliminada) {
              throw new Error('La transferencia contiene la eliminación de la pericia que está abierta en este dispositivo. Abrí otra pericia o iniciá una nueva antes de sincronizar; no se borró ningún dato.');
            }

            const storeEliminaciones = tx.objectStore("eliminaciones");
            tombstones.forEach(marca => storeEliminaciones.put(marca));

            // El tombstone remoto prevalece también sobre una copia activa preexistente.
            existentes = existentes.filter(registro => {
              if (!identidadesEliminadas.has(identidadDe(registro))) return true;
              store.delete(registro.id);
              window.AutoPeritIAAdjuntosLocales.eliminarAdjuntosEnTransaccion(tx, registro.id);
              eliminadosPorSincronizacion++;
              return false;
            });

            // Nunca reincorporar desde la transferencia una identidad ya eliminada.
          }
          // Incluso un respaldo manual se filtra contra tombstones leídos dentro
          // de esta transacción. Si se autorizó recrear una pericia, ya tendrá
          // una identidad nueva y no coincidirá con la marca histórica.
          datosAImportar = datos.filter(registro =>
            !identidadesEliminadas.has(identidadDe(registro))
          );
          registrosOmitidosPorEliminacion += datos.length - datosAImportar.length;

          if (!(paquetesImportacion instanceof Map)) {
            throw new Error('No se prepararon los anexos binarios. No se importó ningún registro.');
          }
          const prepararPaqueteConflictoImportado = (paqueteOriginal, copia) => {
            if (!paqueteOriginal || !copia) {
              throw new Error('No se pudo preparar la copia documental del conflicto.');
            }
            const paquete = String(paqueteOriginal.registro.id) === String(copia.id)
              ? paqueteOriginal
              : window.AutoPeritIAAdjuntosLocales.reubicarRegistroPreparado(paqueteOriginal, copia.id);
            // Transferir solo metadatos de conflicto. No reemplazar el registro
            // preparado completo: eso reintroduciría Data URL y perdería las
            // referencias Blob que se acaban de preparar para IndexedDB.
            paquete.registro.id = copia.id;
            paquete.registro.identidadRegistro = copia.identidadRegistro;
            paquete.registro.idConflictoOrigen = copia.idConflictoOrigen;
            paquete.registro.firmaConflictoOrigen = copia.firmaConflictoOrigen;
            paquete.registro.estadoSync = copia.estadoSync;
            return paquete;
          };

          const programarGuardadoImportado = (paqueteBase, idDestino, identidadDestino) => {
            if (!paqueteBase) throw new Error('Falta el paquete binario de una pericia importada.');
            const paquete = String(paqueteBase.registro.id) === String(idDestino)
              ? paqueteBase
              : window.AutoPeritIAAdjuntosLocales.reubicarRegistroPreparado(paqueteBase, idDestino);
            delete paquete.registro._ordenImportacionTemporal;
            paquete.registro.identidadRegistro = identidadDestino ||
              paquete.registro.identidadRegistro || String(idDestino);
            const claveCOPImportada = obtenerClaveUnicidadCOP(paquete.registro);
            if (claveCOPImportada) paquete.registro._claveUnicidadCOP = claveCOPImportada;
            else delete paquete.registro._claveUnicidadCOP;
            const storeAdjuntos = tx.objectStore('adjuntos');
            const consultaAdjuntos = storeAdjuntos.index('periciaId').getAllKeys(
              IDBKeyRange.only(String(idDestino))
            );
            consultaAdjuntos.onsuccess = () => {
              (consultaAdjuntos.result || []).forEach(clave => storeAdjuntos.delete(clave));
              paquete.adjuntos.forEach(adjunto => storeAdjuntos.put(adjunto));
              store.put(paquete.registro);
            };
            consultaAdjuntos.onerror = () => {
              errorTransaccion = consultaAdjuntos.error ||
                new Error('No se pudieron reemplazar los anexos de la pericia importada.');
              try { tx.abort(); } catch (_) {}
            };
            return paquete.registro;
          };

          const procesarItemImportado = (itemOriginal, paqueteOriginal) => {
            const item = { ...itemOriginal };
            if (!paqueteOriginal) {
              throw new Error('Falta el paquete binario preparado para la pericia ' +
                String(item.id) + '. Se canceló la importación completa.');
            }
            const firma = paqueteOriginal.firma || obtenerFirmaPericia(item);
            item._firmaPericiaCompleta = firma;

            const copiaConflicto = existentes.find(registro =>
              String(registro.idConflictoOrigen ?? '') === String(item.id) &&
              registro.firmaConflictoOrigen === firma
            );
            if (copiaConflicto) return;

            const mismoRegistro = existentes.find(registro => mismaIdentidadPericia(registro, item));
            if (mismoRegistro) {
              if ((item.actualizadoEn || 0) > (mismoRegistro.actualizadoEn || 0)) {
                const identidad = mismoRegistro.identidadRegistro ||
                  item.identidadRegistro || obtenerIdentidadLegadaPericia(mismoRegistro) ||
                  obtenerIdentidadLegadaPericia(item);
                const identidadAbierta = String(identidadPericiaActual || '').trim();
                const editorAbierto = esTransferenciaDispositivos && (
                  (informeActualId != null && String(informeActualId) === String(mismoRegistro.id)) ||
                  (identidadAbierta && identidadAbierta === String(identidad || ''))
                );
                if (editorAbierto) {
                  const copia = crearCopiaConflictoPericia(item, item.id, firma);
                  const paqueteCopia = prepararPaqueteConflictoImportado(paqueteOriginal, copia);
                  programarGuardadoImportado(paqueteCopia, copia.id, copia.identidadRegistro);
                  existentes.push(copia);
                  conflictos++;
                } else {
                  programarGuardadoImportado(paqueteOriginal, mismoRegistro.id, identidad);
                  actualizados++;
                }
              }
              return;
            }

            const mismoId = existentes.find(registro => String(registro.id) === String(item.id));
            if (mismoId) {
              const copia = crearCopiaConflictoPericia(item, item.id, firma);
              const paqueteCopia = prepararPaqueteConflictoImportado(paqueteOriginal, copia);
              programarGuardadoImportado(paqueteCopia, copia.id, copia.identidadRegistro);
              existentes.push(copia);
              conflictos++;
              return;
            }

            const claveNatural = obtenerClaveIdentidadPericia(item);
            const mismaClaveNatural = claveNatural && existentes.find(registro =>
              obtenerClaveIdentidadPericia(registro) === claveNatural
            );
            if (mismaClaveNatural) {
              const copia = item.idConflictoOrigen != null && item.firmaConflictoOrigen
                ? item
                : crearCopiaConflictoPericia(item, item.id, firma);
              if (String(copia.id) !== String(item.id)) {
                const paqueteCopia = prepararPaqueteConflictoImportado(paqueteOriginal, copia);
                programarGuardadoImportado(paqueteCopia, copia.id, copia.identidadRegistro);
              } else {
                programarGuardadoImportado(paqueteOriginal, copia.id, copia.identidadRegistro);
              }
              existentes.push(copia);
              conflictos++;
              return;
            }

            const mismaNumeracionCOP = buscarDuplicadoCOP(item, existentes);
            if (mismaNumeracionCOP) {
              const copia = item.idConflictoOrigen != null && item.firmaConflictoOrigen
                ? item
                : crearCopiaConflictoPericia(item, item.id);
              if (String(copia.id) !== String(item.id)) {
                const paqueteCopia = prepararPaqueteConflictoImportado(paqueteOriginal, copia);
                programarGuardadoImportado(paqueteCopia, copia.id, copia.identidadRegistro);
              } else {
                programarGuardadoImportado(paqueteOriginal, copia.id, copia.identidadRegistro);
              }
              existentes.push(copia);
              conflictos++;
              return;
            }

            item.identidadRegistro = item.identidadRegistro || obtenerIdentidadLegadaPericia(item) || undefined;
            programarGuardadoImportado(paqueteOriginal, item.id, item.identidadRegistro);
            existentes.push(item);
            importados++;
          };

          const procesarSiguientePaquete = indice => {
            if (indice >= datosAImportar.length) return;
            const item = datosAImportar[indice];
            if (!usarStagingTemporal) {
              procesarItemImportado(item, paquetesImportacion.get(String(item.id)));
              procesarSiguientePaquete(indice + 1);
              return;
            }
            const orden = item._ordenImportacionTemporal;
            if (!Number.isSafeInteger(orden) || orden < 0) {
              throw new Error('Se perdió la referencia temporal de un registro importado.');
            }
            const clave = String(sesionImportacionTemporal) + ':' + String(orden).padStart(12, '0');
            const solicitud = tx.objectStore('importacionTemporal').get(clave);
            solicitud.onsuccess = () => {
              try {
                const temporal = solicitud.result;
                if (!temporal || temporal.sesion !== sesionImportacionTemporal || temporal.orden !== orden) {
                  throw new Error('Falta un paquete temporal de la pericia ' + String(item.id) + '. Se canceló la importación completa.');
                }
                const paquete = { registro: temporal.registro, adjuntos: temporal.adjuntos || [], firma: temporal.firma || '' };
                procesarItemImportado(item, paquete);
                procesarSiguientePaquete(indice + 1);
              } catch (error) {
                errorTransaccion = error;
                try { tx.abort(); } catch (_) {}
              }
            };
            solicitud.onerror = () => {
              errorTransaccion = solicitud.error || new Error('No se pudo recuperar un paquete temporal de importación.');
              try { tx.abort(); } catch (_) {}
            };
          };
          procesarSiguientePaquete(0);
        } catch (error) {
          errorTransaccion = error;
          try { tx.abort(); } catch (_) {}
        }
      };

      const existentesLeidos = [];
      reqExistentes.onsuccess = evento => {
        const cursor = evento.target.result;
        if (cursor) {
          const registro = cursor.value || {};
          existentesLeidos.push({
            id: registro.id,
            identidadRegistro: registro.identidadRegistro,
            idConflictoOrigen: registro.idConflictoOrigen,
            firmaConflictoOrigen: registro.firmaConflictoOrigen,
            numInforme: registro.numInforme,
            sumario: registro.sumario,
            fechaInformeInput: registro.fechaInformeInput,
            anioNumeracionCOP: registro.anioNumeracionCOP,
            periodoNumeracionCOP: registro.periodoNumeracionCOP,
            actualizadoEn: registro.actualizadoEn
          });
          cursor.continue();
          return;
        }
        existentes = existentesLeidos;
        aplicarImportacion();
      };
      reqExistentes.onerror = () => {
        errorTransaccion = reqExistentes.error || new Error('No se pudieron consultar los registros antes de importar.');
        console.error(errorTransaccion);
        try { tx.abort(); } catch (err) {}
      };

      const reqEliminaciones = tx.objectStore("eliminaciones").getAll();
      reqEliminaciones.onsuccess = () => {
        eliminacionesLocales = reqEliminaciones.result || [];
        aplicarImportacion();
      };
      reqEliminaciones.onerror = () => {
        errorTransaccion = reqEliminaciones.error || new Error('No se pudieron consultar las eliminaciones locales.');
        console.error(errorTransaccion);
        try { tx.abort(); } catch (err) {}
      };

      tx.oncomplete = async () => {
        paquetesImportacion.clear();
        await limpiarStaging();
        actualizarContadorBD();
        renderizarBD('basedatos');
        renderizarBD('mispericias');
        notificarCambioBaseLocal('importacion');
        if (!event.silent) {
          alert((esTransferenciaDispositivos ? 'Transferencia procesada: ' : 'Respaldo procesado: ') +
            importados + ' nuevos, ' + actualizados + ' actualizados y ' + conflictos +
            ' conflictos conservados como copias separadas. Integridad verificada: ' +
            registrosVerificados + '. Respaldos heredados sin sello: ' + registrosHeredados +
            '. Omitidos por eliminación: ' + registrosOmitidosPorEliminacion +
            '. Eliminados por sincronización: ' + eliminadosPorSincronizacion +
            '. Recreados con identidad nueva: ' + registrosRecreadosPorEliminacion +
            '. No se sobrescribieron expedientes de identidad distinta.');
        }
        if (typeof event.onComplete === 'function') event.onComplete({ ok: true, importados, actualizados, conflictos, eliminadosPorSincronizacion });
        event.target.value = '';
      };
      tx.onerror = () => {
        console.error('Error al importar el respaldo:', errorTransaccion || tx.error);
      };
      tx.onabort = async () => {
        paquetesImportacion.clear();
        await limpiarStaging();
        console.error('Importación cancelada:', errorTransaccion || tx.error);
        const mensaje = errorTransaccion?.message || 'La base local revirtió la transacción completa.';
        if (!event.silent) alert('No se confirmó la importación. ' + mensaje);
        if (typeof event.onComplete === 'function') event.onComplete({ ok: false, error: mensaje });
        event.target.value = '';
      };
    } catch (err) {
      await limpiarStaging();
      console.error('No se pudo iniciar la importación:', err);
      const mensaje = 'No se pudo iniciar la importación del respaldo. ' + (err?.message || '');
      if (!event.silent) alert(mensaje);
      event.target.value = '';
      completar({ ok: false, error: mensaje });
    }
}
