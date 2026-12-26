/* Archivo Fotográfico Pericial: ZIP convencional, con originales intactos. */
(function instalarArchivoFotografico(global) {
  'use strict';

  const MIME_EXTENSION = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  };

  function nombreSeguro(valor, alternativo) {
    const limpio = String(valor || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
    return limpio || alternativo;
  }

  function textoCSV(valor) {
    return '"' + String(valor ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
  }

  function crearTablaCRC32() {
    const tabla = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      tabla[n] = c >>> 0;
    }
    return tabla;
  }
  const tablaCRC32 = crearTablaCRC32();

  function calcularCRC32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = tablaCRC32[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function fechaDOS(fecha) {
    const anio = Math.max(1980, fecha.getFullYear());
    return {
      hora: (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | Math.floor(fecha.getSeconds() / 2),
      dia: ((anio - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate()
    };
  }

  function crearZIP(archivos) {
    const codificador = new TextEncoder();
    const partes = [];
    const directorioCentral = [];
    let desplazamiento = 0;
    const ahora = fechaDOS(new Date());

    archivos.forEach(archivo => {
      const nombre = codificador.encode(archivo.nombre);
      const datos = archivo.blob;
      const crc = archivo.crc32;
      if (datos.size > 0xffffffff || desplazamiento > 0xffffffff) {
        throw new Error('El archivo supera el límite del formato ZIP clásico (4 GB).');
      }
      const local = new Uint8Array(30 + nombre.length);
      const vistaLocal = new DataView(local.buffer);
      vistaLocal.setUint32(0, 0x04034b50, true);
      vistaLocal.setUint16(4, 20, true);
      vistaLocal.setUint16(6, 0x0800, true);
      vistaLocal.setUint16(8, 0, true);
      vistaLocal.setUint16(10, ahora.hora, true);
      vistaLocal.setUint16(12, ahora.dia, true);
      vistaLocal.setUint32(14, crc, true);
      vistaLocal.setUint32(18, datos.size, true);
      vistaLocal.setUint32(22, datos.size, true);
      vistaLocal.setUint16(26, nombre.length, true);
      vistaLocal.setUint16(28, 0, true);
      local.set(nombre, 30);
      partes.push(local, datos);

      const central = new Uint8Array(46 + nombre.length);
      const vistaCentral = new DataView(central.buffer);
      vistaCentral.setUint32(0, 0x02014b50, true);
      vistaCentral.setUint16(4, 20, true);
      vistaCentral.setUint16(6, 20, true);
      vistaCentral.setUint16(8, 0x0800, true);
      vistaCentral.setUint16(10, 0, true);
      vistaCentral.setUint16(12, ahora.hora, true);
      vistaCentral.setUint16(14, ahora.dia, true);
      vistaCentral.setUint32(16, crc, true);
      vistaCentral.setUint32(20, datos.size, true);
      vistaCentral.setUint32(24, datos.size, true);
      vistaCentral.setUint16(28, nombre.length, true);
      vistaCentral.setUint16(30, 0, true);
      vistaCentral.setUint16(32, 0, true);
      vistaCentral.setUint16(34, 0, true);
      vistaCentral.setUint16(36, 0, true);
      vistaCentral.setUint32(38, 0, true);
      vistaCentral.setUint32(42, desplazamiento, true);
      central.set(nombre, 46);
      directorioCentral.push(central);
      desplazamiento += local.length + datos.size;
    });

    const inicioCentral = desplazamiento;
    let tamanoCentral = 0;
    directorioCentral.forEach(parte => {
      partes.push(parte);
      desplazamiento += parte.length;
      tamanoCentral += parte.length;
    });
    if (archivos.length > 0xffff || desplazamiento > 0xffffffff) {
      throw new Error('El archivo supera los límites del formato ZIP clásico.');
    }
    const fin = new Uint8Array(22);
    const vistaFin = new DataView(fin.buffer);
    vistaFin.setUint32(0, 0x06054b50, true);
    vistaFin.setUint16(4, 0, true);
    vistaFin.setUint16(6, 0, true);
    vistaFin.setUint16(8, archivos.length, true);
    vistaFin.setUint16(10, archivos.length, true);
    vistaFin.setUint32(12, tamanoCentral, true);
    vistaFin.setUint32(16, inicioCentral, true);
    vistaFin.setUint16(20, 0, true);
    partes.push(fin);
    return new Blob(partes, { type: 'application/zip' });
  }

  async function leerRegistroYAdjuntos(id) {
    const tx = db.transaction(['informes', 'adjuntos'], 'readonly');
    const resultado = await new Promise((resolve, reject) => {
      let registro = null;
      let adjuntos = [];
      const reqRegistro = tx.objectStore('informes').get(id);
      reqRegistro.onsuccess = () => { registro = reqRegistro.result || null; };
      reqRegistro.onerror = () => reject(reqRegistro.error || new Error('No se pudo leer la pericia.'));
      const reqAdjuntos = tx.objectStore('adjuntos').index('periciaId').getAll(IDBKeyRange.only(String(id)));
      reqAdjuntos.onsuccess = () => { adjuntos = reqAdjuntos.result || []; };
      reqAdjuntos.onerror = () => reject(reqAdjuntos.error || new Error('No se pudieron leer los originales fotográficos.'));
      tx.oncomplete = () => resolve({ registro, adjuntos });
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura de los datos locales.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la lectura de los datos locales.'));
    });
    if (!resultado.registro) throw new Error('No se encontró la pericia guardada.');
    return resultado;
  }

  async function blobDesdeFoto(foto, mapaAdjuntos) {
    if (foto?.blobOriginal instanceof Blob) return foto.blobOriginal;
    if (foto?.dataUrlOriginal && typeof foto.dataUrlOriginal === 'string') {
      const respuesta = await fetch(foto.dataUrlOriginal);
      if (!respuesta.ok) throw new Error('No se pudo recuperar un original fotográfico.');
      return respuesta.blob();
    }
    const clave = foto?.referenciasAdjuntos?.['foto-original'];
    const adjunto = clave ? mapaAdjuntos.get(clave) : null;
    if (!adjunto || !(adjunto.blob instanceof Blob)) {
      throw new Error('Falta el original de la fotografía ' + (foto?.id ?? '') + '. No se generó un ZIP incompleto.');
    }
    if (adjunto.blob.size !== Number(adjunto.tamano) ||
        adjunto.blob.type.toLowerCase() !== String(adjunto.mimeType || '').toLowerCase()) {
      throw new Error('Los datos del original fotográfico no coinciden. No se generó el ZIP.');
    }
    const bytes = await adjunto.blob.arrayBuffer();
    const huella = await global.crypto.subtle.digest('SHA-256', bytes);
    const sha = Array.from(new Uint8Array(huella), b => b.toString(16).padStart(2, '0')).join('');
    if (sha.toLowerCase() !== String(adjunto.sha256 || '').toLowerCase()) {
      throw new Error('Falló la verificación SHA-256 de una fotografía original.');
    }
    return adjunto.blob;
  }

  function obtenerJsPDF() {
    const Constructor = global.jspdf?.jsPDF || global.jsPDF;
    if (typeof Constructor !== 'function') {
      throw new Error('No está disponible el generador PDF. Comprobá la conexión y volvé a cargar AutoPeritIA.');
    }
    return Constructor;
  }

  function agregarTextoAjustado(doc, texto, x, y, ancho, opciones = {}) {
    const lineas = doc.splitTextToSize(String(texto || ''), ancho);
    const altoLinea = opciones.altoLinea || 6.35;
    if (y + lineas.length * altoLinea > 277) {
      doc.addPage();
      y = 28;
    }
    doc.text(lineas, opciones.align === 'right' ? x + ancho : x, y, { align: opciones.align || 'left', maxWidth: ancho });
    return y + lineas.length * altoLinea;
  }

  function crearPDFInforme(registro) {
    const JsPDF = obtenerJsPDF();
    const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const margenIzq = 30, margenDer = 10, ancho = 210 - margenIzq - margenDer;
    const plantillas = typeof global.getTemplates === 'function' ? global.getTemplates() : {};
    const encabezado = String(plantillas.encabezado || 'POLICÍA DE LA CIUDAD\nSUPERINTENDENCIA POLICÍA CIENTÍFICA\nDIVISIÓN INGENIERÍA VIAL\nSECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL').split('\n');
    let y = 40;
    doc.setFont('times', 'normal');
    doc.setFontSize(12);
    encabezado.forEach((linea, i) => {
      doc.setFont('times', i === encabezado.length - 1 ? 'italic' : 'bold');
      doc.text(linea, 105, y, { align: 'center' });
      y += 5.5;
    });
    y += 10;
    const texto = String(registro.textoFinal || '');
    if (!texto.trim()) throw new Error('La pericia no contiene un informe técnico para convertir a PDF.');
    const firma = String(plantillas.firma || global.AUTOPERITIA_PERFIL?.professionalSignature || '').split('\n');
    const principales = new Set(['OBJETOS DE LA INSPECCIÓN','ELEMENTOS OFRECIDOS PARA ESTUDIO','DILIGENCIAS PRACTICADAS','CONCLUSIÓN']);
    texto.split(/\r?\n/).forEach(lineaOriginal => {
      const linea = lineaOriginal.trim();
      if (!linea) { y += 2.5; return; }
      const titulo = linea.replace(/^#{1,6}\s*/, '').replace(/^\*\*(.*)\*\*$/, '$1').replace(/:\s*$/, '').trim().toLocaleUpperCase('es-AR');
      const esNumero = linea.startsWith('Informe Técnico Vial preliminar Nro.') || linea.startsWith('INFORME TÉCNICO');
      const esReferencia = linea.startsWith('Ref. Srio.');
      const esFecha = linea.startsWith('Ciudad Autónoma de Buenos Aires,');
      const esTitulo = principales.has(titulo);
      const esSubtitulo = /^(RELEVAMIENTO DEL ESCENARIO|INSPECCIÓN TÉCNICA DE LOS VEHÍCULOS|INSPECCION TÉCNICA DE LOS VEHÍCULOS|DAÑOS ESTRUCTURALES Y VESTIGIOS|SISTEMAS DE SEGURIDAD|ESTADO MECÁNICO|POSICIÓN FINAL Y ORIENTACIÓN)/i.test(titulo);
      const disponible = ancho;
      if (esNumero || esReferencia || esFecha) {
        doc.setFont('times', esReferencia ? 'bold' : 'normal');
        const alineacion = 'right';
        y = agregarTextoAjustado(doc, linea, margenIzq, y, disponible, { align: alineacion });
        if (esFecha) y += 7;
      } else if (esTitulo || esSubtitulo) {
        doc.setFont('times', 'bold');
        y += esTitulo ? 4 : 2;
        y = agregarTextoAjustado(doc, linea, margenIzq, y, disponible);
        y += 2;
      } else {
        doc.setFont('times', 'normal');
        const sangria = /^(VEHÍCULO\s+\d+|LUGAR DEL RELEVAMIENTO|•)/i.test(linea) ? 6 : 12.5;
        y = agregarTextoAjustado(doc, linea, margenIzq + sangria, y, disponible - sangria);
        y += 2.2;
      }
      if (y > 270) { doc.addPage(); y = 28; }
    });
    if (firma.some(linea => linea.trim())) {
      y = Math.max(y + 12, 235);
      if (y > 270) { doc.addPage(); y = 235; }
      doc.setFont('times', 'normal');
      firma.forEach((linea, i) => {
        doc.setFont('times', i === 0 ? 'bold' : 'normal');
        doc.text(linea, 190, y, { align: 'right' });
        y += 6;
      });
    }
    return doc.output('blob');
  }

  async function imagenParaPDF(dataUrl) {
    if (!dataUrl) throw new Error('Una fotografía no tiene imagen de vista para el índice PDF.');
    const imagen = new Image();
    await new Promise((resolve, reject) => {
      imagen.onload = resolve;
      imagen.onerror = () => reject(new Error('No se pudo preparar una fotografía para el índice PDF.'));
      imagen.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = imagen.naturalWidth || imagen.width;
    canvas.height = imagen.naturalHeight || imagen.height;
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('No se pudo preparar el índice fotográfico.');
    contexto.fillStyle = '#fff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagen, 0, 0);
    return { data: canvas.toDataURL('image/jpeg', 0.88), width: canvas.width, height: canvas.height };
  }

  async function crearPDFIndice(fotos) {
    const JsPDF = obtenerJsPDF();
    const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const encabezado = ['POLICÍA DE LA CIUDAD','SUPERINTENDENCIA POLICÍA CIENTÍFICA','DIVISIÓN INGENIERÍA VIAL','SECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL'];
    for (let i = 0; i < fotos.length; i++) {
      if (i > 0 && i % 2 === 0) doc.addPage();
      const posicion = i % 2;
      if (posicion === 0) {
        let hy = 13;
        doc.setFont('times', 'bold');
        doc.setFontSize(9);
        encabezado.forEach((linea, j) => { doc.setFont('times', j === 3 ? 'italic' : 'bold'); doc.text(linea, 105, hy, { align: 'center' }); hy += 4; });
        doc.setFont('times', 'bold');
        doc.setFontSize(12);
        doc.text('ANEXO I — REGISTRO FOTOGRÁFICO', 105, 34, { align: 'center' });
      }
      const foto = fotos[i];
      const imagen = await imagenParaPDF(foto.dataUrl);
      const area = { x: 22, y: posicion === 0 ? 43 : 151, w: 166, h: 83 };
      const escala = Math.min(area.w / imagen.width, area.h / imagen.height);
      const w = imagen.width * escala, h = imagen.height * escala;
      const x = area.x + (area.w - w) / 2, y = area.y + (area.h - h) / 2;
      doc.addImage(imagen.data, 'JPEG', x, y, w, h, undefined, 'MEDIUM');
      doc.setFont('times', 'bold');
      doc.setFontSize(10);
      const etiqueta = 'PLACA N° ' + (i + 1) + ':';
      doc.text(etiqueta, 105, area.y + area.h + 7, { align: 'center' });
      doc.setFont('times', 'normal');
      const epigrafe = String(foto.epigrafe || 'Sin epígrafe');
      const vehiculo = foto.vehiculoId ? ' · ' + String(foto.vehiculoId) : '';
      const lineas = doc.splitTextToSize(epigrafe + vehiculo, 166);
      doc.text(lineas, 105, area.y + area.h + 12, { align: 'center' });
    }
    return doc.output('blob');
  }

  function limpiarParaJSON(valor) {
    if (Array.isArray(valor)) return valor.map(limpiarParaJSON);
    if (!valor || typeof valor !== 'object') return valor;
    if (valor instanceof Blob || valor instanceof File) return undefined;
    const salida = {};
    Object.keys(valor).forEach(clave => {
      if (/^(dataUrl|dataUrlOriginal|blobOriginal)$/i.test(clave)) return;
      const limpio = limpiarParaJSON(valor[clave]);
      if (limpio !== undefined) salida[clave] = limpio;
    });
    return salida;
  }

  async function crearArchivoFotografico() {
    const estado = document.getElementById('estadoArchivoFotografico');
    const informar = mensaje => { if (estado) estado.textContent = mensaje; };
    if (typeof db === 'undefined' || !db) throw new Error('La base local todavía no está disponible.');
    if (typeof guardarEnBD !== 'function') throw new Error('No está disponible el guardado de la pericia.');
    informar('Confirmando el último guardado…');
    const guardado = await guardarEnBD(true);
    if (!guardado || typeof informeActualId === 'undefined' || informeActualId == null) {
      throw new Error('Primero completá y guardá la pericia. No se creó ningún archivo.');
    }
    if (!global.crypto?.subtle) throw new Error('Se requiere HTTPS para verificar la integridad de las fotografías.');

    informar('Recuperando registro y originales…');
    const { registro, adjuntos } = await leerRegistroYAdjuntos(informeActualId);
    const registroHidratado = global.AutoPeritIAAdjuntosLocales
      ? await global.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(db, registro, { incluirOriginales: false })
      : registro;
    const fotos = Array.isArray(registro.fotos) ? registro.fotos : [];
    if (!fotos.length) throw new Error('Esta pericia todavía no tiene fotografías.');
    const mapaAdjuntos = new Map(adjuntos.map(adjunto => [adjunto.clave, adjunto]));
    const cop = nombreSeguro(registro.numInforme, 'sin-COP');
    const sumario = nombreSeguro(registro.sumario, 'sin-sumario');
    const anio = String(registro.anioNumeracionCOP || registro.fechaInformeInput?.slice(0, 4) || new Date().getFullYear());
    const nombreBase = 'Archivo_Fotografico_COP-' + cop + '_Sumario-' + sumario + '_Anio-' + anio;
    const archivos = [];
    const manifiestoFotos = [];
    const fotosIndice = [];

    for (let i = 0; i < fotos.length; i++) {
      informar('Verificando fotografía original ' + (i + 1) + ' de ' + fotos.length + '…');
      const foto = fotos[i] || {};
      const blob = await blobDesdeFoto(foto, mapaAdjuntos);
      const mime = String(blob.type || 'image/jpeg').toLowerCase();
      const extension = MIME_EXTENSION[mime];
      if (!extension) throw new Error('Formato fotográfico no admitido en la foto ' + (i + 1) + '.');
      const numero = String(i + 1).padStart(3, '0');
      const nombreFoto = 'Foto_' + numero + '.' + extension;
      const bytes = await blob.arrayBuffer();
      const shaBuffer = await global.crypto.subtle.digest('SHA-256', bytes);
      const sha256 = Array.from(new Uint8Array(shaBuffer), b => b.toString(16).padStart(2, '0')).join('');
      archivos.push({ nombre: 'Fotografias_Originales/' + nombreFoto, blob, crc32: calcularCRC32(new Uint8Array(bytes)) });
      manifiestoFotos.push({
        numero: i + 1, archivo: nombreFoto, identificador: foto.id ?? '',
        epigrafe: foto.epigrafe || '', sector: foto.sectorToma || '',
        vehiculo: foto.vehiculoId || '', mime, tamanoBytes: blob.size, sha256
      });
      const fotoVista = registroHidratado.fotos?.[i] || foto;
      fotosIndice.push({ ...foto, dataUrl: fotoVista.dataUrl || foto.dataUrl || '', numero: i + 1 });
    }

    informar('Generando informe PDF…');
    const pdfInforme = crearPDFInforme(registro);
    informar('Generando índice fotográfico PDF…');
    const pdfIndice = await crearPDFIndice(fotosIndice);
    const datos = {
      aplicacion: 'AutoPeritIA',
      tipo: 'archivo-pericial-completo',
      version: 2,
      generadoEn: new Date().toISOString(),
      identificacion: {
        cop: registro.numInforme || '', sumario: registro.sumario || '',
        anioNumeracionCOP: anio, fechaInforme: registro.fechaInformeInput || '',
        fechaGuardado: registro.fechaGuardado || '', comisaria: registro.comisaria || '',
        fiscalia: registro.fiscalia || '', caratula: registro.caratula || '',
        lugar: registro.lugarHecho || '', horaArribo: registro.horaArribo || '',
        operador: global.AUTOPERITIA_PERFIL?.displayName || '',
        jerarquia: global.AUTOPERITIA_PERFIL?.hierarchy || '',
        legajo: global.AUTOPERITIA_PERFIL?.legajo || '',
        dependencia: 'Sección Investigación Científica Vial'
      },
      registroCompleto: limpiarParaJSON(registro),
      fotografias: manifiestoFotos,
      integridad: {
        algoritmo: 'SHA-256',
        alcance: 'Huella individual de cada fotografía original incluida. Permite detectar modificaciones posteriores; no certifica por sí sola autoría ni fecha de captura.'
      }
    };
    const datosBlob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json;charset=utf-8' });
    archivos.push(
      { nombre: 'DATOS_PERICIA.json', blob: datosBlob },
      { nombre: 'Informe/Informe_Tecnico.pdf', blob: pdfInforme },
      { nombre: 'Indice_Fotografico.pdf', blob: pdfIndice }
    );
    for (const archivo of archivos) {
      if (archivo.crc32 == null) archivo.crc32 = calcularCRC32(new Uint8Array(await archivo.blob.arrayBuffer()));
    }
    informar('Armando ZIP y preparando descarga…');
    const zip = crearZIP(archivos);
    const nombreZIP = nombreBase + '.zip';
    const url = URL.createObjectURL(zip);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreZIP;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    informar('ZIP generado: ' + fotos.length + ' originales verificados, 2 PDF y JSON completo · ' + (zip.size / 1024 / 1024).toFixed(2) + ' MB.');
    return { nombre: nombreZIP, cantidad: fotos.length, bytes: zip.size };
  }

  global.crearArchivoFotograficoPericial = async function () {
    const boton = document.getElementById('btnCrearArchivoFotografico');
    if (boton?.disabled) return;
    if (boton) boton.disabled = true;
    try {
      await crearArchivoFotografico();
    } catch (error) {
      console.error('No se pudo crear el Archivo Fotográfico Pericial:', error);
      const estado = document.getElementById('estadoArchivoFotografico');
      if (estado) estado.textContent = 'No se generó el archivo: ' + String(error?.message || error);
      alert('No se pudo crear el Archivo Fotográfico Pericial.\n\n' + String(error?.message || error));
    } finally {
      if (boton) boton.disabled = false;
    }
  };
})(window);
