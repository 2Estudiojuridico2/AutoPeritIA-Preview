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

    informar('Recuperando fotografías originales…');
    const { registro, adjuntos } = await leerRegistroYAdjuntos(informeActualId);
    const fotos = Array.isArray(registro.fotos) ? registro.fotos : [];
    if (!fotos.length) throw new Error('Esta pericia todavía no tiene fotografías.');
    if (!global.crypto?.subtle) throw new Error('Se requiere HTTPS para verificar la integridad de las fotografías.');

    const mapaAdjuntos = new Map(adjuntos.map(adjunto => [adjunto.clave, adjunto]));
    const cop = nombreSeguro(registro.numInforme, 'sin-COP');
    const sumario = nombreSeguro(registro.sumario, 'sin-sumario');
    const anio = String(registro.anioNumeracionCOP || registro.fechaInformeInput?.slice(0, 4) || new Date().getFullYear());
    const carpeta = 'Archivo_Fotografico_COP-' + cop + '_Sumario-' + sumario + '_Anio-' + anio;
    const archivos = [];
    const indice = [];
    const manifiestoFotos = [];

    for (let i = 0; i < fotos.length; i++) {
      informar('Verificando original ' + (i + 1) + ' de ' + fotos.length + '…');
      const foto = fotos[i] || {};
      const blob = await blobDesdeFoto(foto, mapaAdjuntos);
      const mime = String(blob.type || 'image/jpeg').toLowerCase();
      const extension = MIME_EXTENSION[mime];
      if (!extension) throw new Error('Formato fotográfico no admitido en la foto ' + (i + 1) + '.');
      const nombre = 'Fotografias_Originales/Foto_' + String(i + 1).padStart(3, '0') + '.' + extension;
      const bytes = await blob.arrayBuffer();
      const shaBuffer = await global.crypto.subtle.digest('SHA-256', bytes);
      const sha256 = Array.from(new Uint8Array(shaBuffer), b => b.toString(16).padStart(2, '0')).join('');
      archivos.push({ nombre, blob, crc32: calcularCRC32(new Uint8Array(bytes)) });
      const fila = {
        numero: i + 1,
        archivo: 'Foto_' + String(i + 1).padStart(3, '0') + '.' + extension,
        identificador: foto.id ?? '',
        epigrafe: foto.epigrafe || '',
        sector: foto.sectorToma || '',
        vehiculo: foto.vehiculoId || '',
        mime,
        tamanoBytes: blob.size,
        sha256
      };
      indice.push(fila);
      manifiestoFotos.push(fila);
    }

    const datos = {
      aplicacion: 'AutoPeritIA',
      tipo: 'archivo-fotografico-pericial',
      version: 1,
      generadoEn: new Date().toISOString(),
      identificacion: {
        cop: registro.numInforme || '',
        sumario: registro.sumario || '',
        anioNumeracionCOP: anio,
        fechaInforme: registro.fechaInformeInput || '',
        fechaGuardado: registro.fechaGuardado || '',
        comisaria: registro.comisaria || '',
        fiscalia: registro.fiscalia || '',
        caratula: registro.caratula || '',
        lugar: registro.lugarHecho || '',
        horaArribo: registro.horaArribo || '',
        operador: global.AUTOPERITIA_PERFIL?.displayName || '',
        jerarquia: global.AUTOPERITIA_PERFIL?.hierarchy || '',
        legajo: global.AUTOPERITIA_PERFIL?.legajo || '',
        dependencia: 'Sección Investigación Científica Vial'
      },
      informeTecnico: String(registro.textoFinal || ''),
      vehiculos: Array.isArray(registro.vehiculosList) ? registro.vehiculosList : [],
      inspeccionOcular: { calzada: registro.ocularCalzada || '', iluminacion: registro.ocularLuz || '', preservacionEscena: registro.ocularEscena || '', observaciones: registro.ocularDetalle || '' },
      fotografias: manifiestoFotos,
      integridad: {
        algoritmo: 'SHA-256',
        alcance: 'Huella individual de cada archivo fotográfico incluido. Permite detectar modificaciones posteriores; no certifica por sí sola autoría ni fecha de captura.'
      }
    };

    const lineasCSV = [
      ['N°', 'Archivo', 'Identificador', 'Epígrafe', 'Sector', 'Vehículo', 'Tipo', 'Tamaño (bytes)', 'SHA-256'].map(textoCSV).join(';'),
      ...indice.map(f => [f.numero, f.archivo, f.identificador, f.epigrafe, f.sector, f.vehiculo, f.mime, f.tamanoBytes, f.sha256].map(textoCSV).join(';'))
    ];
    const textoIdentificatorio = [
      'DATOS IDENTIFICATORIOS DE LA PERICIA',
      'AutoPeritIA · Sección Investigación Científica Vial',
      '',
      'COP: ' + (registro.numInforme || 'No consignado'),
      'Sumario: ' + (registro.sumario || 'No consignado'),
      'Año de numeración: ' + anio,
      'Fecha del informe: ' + (registro.fechaInformeInput || 'No consignada'),
      'Hora de arribo: ' + (registro.horaArribo || 'No consignada'),
      'Comisaría: ' + (registro.comisaria || 'No consignada'),
      'Fiscalía: ' + (registro.fiscalia || 'No consignada'),
      'Carátula: ' + (registro.caratula || 'No consignada'),
      'Lugar: ' + (registro.lugarHecho || 'No consignado'),
      'Operador: ' + (global.AUTOPERITIA_PERFIL?.displayName || 'No consignado'),
      'Jerarquía: ' + (global.AUTOPERITIA_PERFIL?.hierarchy || 'No consignada'),
      'Legajo: ' + (global.AUTOPERITIA_PERFIL?.legajo || 'No consignado'),
      '',
      'Vehículos relevados: ' + (Array.isArray(registro.vehiculosList) ? registro.vehiculosList.length : 0),
      ...(Array.isArray(registro.vehiculosList) ? registro.vehiculosList.map((v, i) =>
        (i + 1) + '. ' + [v?.tipo, v?.marcaModelo, v?.dominio].filter(Boolean).join(' · ')
      ) : []),
      '',
      'INTEGRIDAD',
      'Cada fotografía cuenta con una huella SHA-256 consignada en el índice CSV y en DATOS_PERICIA.json.',
      'La huella permite detectar cambios posteriores; no acredita por sí sola autoría ni fecha de captura.'
    ].join('\\r\\n');
    const textoInforme = String(registro.textoFinal || 'No se consignó texto final.');

    archivos.push(
      { nombre: 'DATOS_PERICIA.json', blob: new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json;charset=utf-8' }) },
      { nombre: 'DATOS_E_INFORME.txt', blob: new Blob(['\ufeff', textoPlano], { type: 'text/plain;charset=utf-8' }) },
      { nombre: 'INDICE_FOTOGRAFICO.csv', blob: new Blob(['\ufeff', lineasCSV.join('\r\n')], { type: 'text/csv;charset=utf-8' }) }
    );
    for (const archivo of archivos) {
      if (archivo.crc32 == null) archivo.crc32 = calcularCRC32(new Uint8Array(await archivo.blob.arrayBuffer()));
    }

    informar('Preparando archivo ZIP…');
    const zip = crearZIP(archivos);
    const nombreZIP = carpeta + '.zip';
    const url = URL.createObjectURL(zip);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreZIP;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    informar('Archivo generado: ' + fotos.length + ' originales verificados · ' + (zip.size / 1024 / 1024).toFixed(2) + ' MB.');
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
