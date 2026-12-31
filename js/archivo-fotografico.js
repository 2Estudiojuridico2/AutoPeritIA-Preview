/* Archivo Fotográfico Pericial: ZIP convencional, con originales intactos. */
(function instalarArchivoFotografico(global) {
  'use strict';

  let promesaMotorPDF = null;

  // El motor PDF se carga bajo demanda: la aplicación de campo no necesita
  // descargar html2pdf hasta que el operador genere el archivo pericial ZIP.
  async function asegurarMotorPDF() {
    if (typeof global.html2pdf === 'function') return;
    if (promesaMotorPDF) return promesaMotorPDF;

    promesaMotorPDF = (async () => {
      const urls = [
        'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
        'https://unpkg.com/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js'
      ];
      const errores = [];

      for (const url of urls) {
        try {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            let finalizado = false;
            const finalizar = error => {
              if (finalizado) return;
              finalizado = true;
              clearTimeout(limite);
              if (error) {
                script.remove();
                reject(error);
              } else if (typeof global.html2pdf === 'function') {
                resolve();
              } else {
                script.remove();
                reject(new Error('El archivo cargó sin registrar html2pdf.'));
              }
            };
            const limite = setTimeout(
              () => finalizar(new Error('Tiempo de espera agotado al cargar el motor PDF.')),
              20000
            );
            script.src = url;
            script.async = true;
            script.onload = () => finalizar();
            script.onerror = () => finalizar(new Error('No se pudo descargar el motor PDF.'));
            (document.head || document.body).appendChild(script);
          });
          global.AUTOPERITIA_PDF_ERROR = '';
          global.AUTOPERITIA_PDF_URL = url;
          return;
        } catch (error) {
          errores.push(url + ': ' + String(error?.message || error));
        }
      }

      global.AUTOPERITIA_PDF_ERROR = errores.join(' | ') || 'No se pudo inicializar html2pdf.';
      throw new Error('No está disponible el motor PDF. ' + global.AUTOPERITIA_PDF_ERROR);
    })();

    try {
      await promesaMotorPDF;
    } catch (error) {
      promesaMotorPDF = null;
      throw error;
    }
  }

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
    // La huella se calcula una sola vez en el bucle de exportación, donde
    // también se construye el manifiesto y el CRC32 con el mismo ArrayBuffer.
    // Evita leer y procesar dos veces cada original fotográfico.
    return adjunto.blob;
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

  function escaparHTMLArchivo(valor) {
    return String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function construirTextoNotaElevacion(registro, anio) {
    const num = String(registro.numInforme || '[XXXX]');
    const sum = String(registro.sumario || '[XXXXXX]');
    const cv = String(registro.comisaria || '[XX]');
    const fisc = String(registro.fiscalia || 'OESTE');
    const carat = String(registro.caratula || 'LESIONES CULPOSAS');
    const fojas = Math.max(1, Number.parseInt(registro.cantFojas, 10) || 2);
    const dia = String(registro.elevDia || '____');
    const mes = String(registro.elevMes || '____________');
    const anioNota = String(registro.elevAnio || anio);
    let resumen = String(registro.elevacionResumenVehiculos || '').trim();
    if (!resumen && Array.isArray(registro.vehiculosList)) {
      resumen = registro.vehiculosList.map((v, i) => {
        const partes = [v?.tipo, v?.marcaModelo, v?.dominio ? 'Dominio ' + v.dominio : ''].filter(Boolean);
        return partes.length ? 'VEHÍCULO ' + (i + 1) + ': ' + partes.join(' — ') : '';
      }).filter(Boolean).join('\n');
    }
    const documentacion = ['[✓] Informe Técnico'];
    const incluirFotos = registro.elevacionIncluirFotos !== false && Array.isArray(registro.fotos) && registro.fotos.length > 0;
    if (incluirFotos) documentacion.push('[✓] Anexo I — Registro fotográfico (' + registro.fotos.length + ' fotografías)');
    const incluirCroquis = registro.elevacionIncluirCroquis !== false &&
      (Boolean(registro.croquisFijadoDataUrl) || Boolean(registro.croquisElementos?.length));
    if (incluirCroquis) documentacion.push('[✓] Anexo II — Croquis ilustrativo');
    if (registro.elevacionIncluirOtros) documentacion.push('[✓] ' + (registro.elevacionOtrosDetalle || 'Otra documentación complementaria (se adjunta por separado)'));
    const profesional = global.AUTOPERITIA_PERFIL && typeof global.AUTOPERITIA_PERFIL === 'object'
      ? [global.AUTOPERITIA_PERFIL.hierarchy,
          global.AUTOPERITIA_PERFIL.legajo ? 'Legajo Nº ' + global.AUTOPERITIA_PERFIL.legajo : '',
          global.AUTOPERITIA_PERFIL.displayName].filter(Boolean).join(', ')
      : '';
    const letras = {1:'UNA (01)',2:'DOS (02)',3:'TRES (03)',4:'CUATRO (04)',5:'CINCO (05)',6:'SEIS (06)',7:'SIETE (07)',8:'OCHO (08)',9:'NUEVE (09)',10:'DIEZ (10)',11:'ONCE (11)',12:'DOCE (12)'};
    return [
      'Sección Investigación Científica Vial',
      'Informe Técnico Nº ' + num + '/' + anio,
      '',
      'Ciudad Autónoma de Buenos Aires, ' + dia + ' de ' + mes + ' de ' + anioNota + '.',
      '',
      'A la Fiscalía Flagrancia ' + fisc,
      'S................/................D.',
      '',
      'Tengo el agrado de dirigirme a Ud., en relación al Sumario N° ' + sum + '/' + anio +
        ', instruidas por la CV ' + cv + ', caratulado ' + carat +
        ', con el fin de remitir el trabajo realizado' + (profesional ? ' por ' + profesional : '') +
        ', numerario de esta Sección Investigación Científica Vial,',
      '',
      resumen,
      '',
      'Documentación que se eleva:',
      documentacion.join('\n'),
      '',
      'En tal sentido se adjunta un Informe Técnico, el cual consta de ' +
        (letras[fojas] || String(fojas) + ' (' + String(fojas).padStart(2, '0') + ')') +
        ' fojas útiles. Sin otro particular, saludo a Ud. muy atte.-'
    ].join('\n');
  }

  async function crearPDFElevacion(registro, anio) {
    if (typeof global.html2pdf !== 'function') {
      throw new Error('No está disponible el motor PDF para la nota de elevación.');
    }
    const texto = construirTextoNotaElevacion(registro, anio);
    const encabezado = typeof global.generarHeaderHTML === 'function'
      ? global.generarHeaderHTML()
      : '<b>POLICÍA DE LA CIUDAD</b><br><b>SUPERINTENDENCIA POLICÍA CIENTÍFICA</b><br><b>DIVISIÓN INGENIERÍA VIAL</b><br><i>SECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL</i>';
    const contenedor = document.createElement('div');
    contenedor.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;width:170mm;background:#fff;color:#000;font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;padding:0;';
    const cabecera = document.createElement('div');
    cabecera.style.cssText = 'text-align:center;font-size:12pt;line-height:1.5;margin-bottom:14pt;';
    cabecera.innerHTML = encabezado;
    contenedor.appendChild(cabecera);
    texto.split('\n').forEach((linea, indice) => {
      if (!linea.trim()) { const espacio=document.createElement('div'); espacio.style.height='5pt'; contenedor.appendChild(espacio); return; }
      const p=document.createElement('p');
      p.textContent=linea;
      p.style.cssText = 'margin:0 0 7pt;line-height:1.5;text-align:' +
        (indice === 1 ? 'left;font-weight:bold' :
         linea.startsWith('Ciudad Autónoma de Buenos Aires,') ? 'right' :
         linea.startsWith('A la Fiscalía') || linea.startsWith('S...') || linea.startsWith('Documentación que se eleva:') ? 'left;font-weight:bold' :
         linea.startsWith('VEHÍCULO') || linea.startsWith('LUGAR DEL RELEVAMIENTO') ? 'left;margin-left:18pt' : 'justify;text-indent:1.25cm') + ';';
      contenedor.appendChild(p);
    });
    document.body.appendChild(contenedor);
    try {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!contenedor.getBoundingClientRect().width || contenedor.innerText.trim().length < 80) {
        throw new Error('La nota de elevación no llegó a renderizarse con contenido. No se creó un PDF vacío.');
      }
      const blob = await global.html2pdf().set({
        margin:[25,25,20,25], filename:'Nota_Elevacion.pdf',
        image:{type:'jpeg',quality:0.98},
        html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',logging:false,scrollX:0,scrollY:0},
        jsPDF:{unit:'mm',format:'a4',orientation:'portrait',compress:true},
        pagebreak:{mode:['css','legacy']}
      }).from(contenedor).outputPdf('blob');
      await validarPDF(blob, 'nota de elevación');
      return blob;
    } finally { contenedor.remove(); }
  }

  async function validarPDF(blob, etiqueta) {
    if (!(blob instanceof Blob) || blob.size < 500) {
      throw new Error('El PDF del ' + etiqueta + ' se generó vacío o incompleto. Se canceló el ZIP para evitar una carpeta defectuosa.');
    }
    const bytes = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...bytes) !== '%PDF-') {
      throw new Error('El archivo del ' + etiqueta + ' no tiene una cabecera PDF válida. Se canceló el ZIP.');
    }
  }

  async function crearPDFInforme(registro) {
    if (typeof global.html2pdf !== 'function') {
      throw new Error('No está disponible el motor PDF. ' + (global.AUTOPERITIA_PDF_ERROR || 'No se pudo cargar html2pdf desde los servidores disponibles.'));
    }
    if (typeof global.construirHTMLCuerpoInforme !== 'function') {
      throw new Error('No está disponible la plantilla institucional del informe.');
    }
    const texto = String(registro.textoFinal || '');
    if (!texto.trim()) throw new Error('La pericia no contiene un informe técnico para convertir a PDF.');
    const contenedor = document.createElement('div');
    contenedor.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;width:170mm;background:#fff;color:#000;font-family:"Times New Roman",Times,serif;font-size:12pt;line-height:1.5;';
    contenedor.innerHTML = global.construirHTMLCuerpoInforme(texto);
    document.body.appendChild(contenedor);
    try {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!contenedor.getBoundingClientRect().width || !contenedor.innerText.trim()) {
        throw new Error('La plantilla del informe no llegó a renderizarse. No se creó un PDF vacío.');
      }
      const opciones = {
        margin: [40, 10, 20, 30],
        filename: 'Informe_Tecnico.pdf',
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
        pagebreak: { mode: ['css', 'legacy'] }
      };
      const blob = await global.html2pdf().set(opciones).from(contenedor).outputPdf('blob');
      await validarPDF(blob, 'informe técnico');
      return blob;
    } finally {
      contenedor.remove();
    }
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
    if (typeof global.html2pdf !== 'function') {
      throw new Error('No está disponible el motor PDF. ' + (global.AUTOPERITIA_PDF_ERROR || 'No se pudo cargar html2pdf desde los servidores disponibles.'));
    }
    const encabezado = [
      'POLICÍA DE LA CIUDAD',
      'SUPERINTENDENCIA POLICÍA CIENTÍFICA',
      'DIVISIÓN INGENIERÍA VIAL',
      'SECCIÓN INVESTIGACIÓN CIENTÍFICA VIAL'
    ];
    const contenedor = document.createElement('div');
    contenedor.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;width:190mm;background:#fff;color:#000;font-family:"Times New Roman",Times,serif;';
    const paginas = [];
    for (let i = 0; i < fotos.length; i += 2) {
      const pagina = document.createElement('section');
      pagina.className = 'pagina-indice-fotografico';
      pagina.style.cssText = 'box-sizing:border-box;width:190mm;height:273mm;padding:0 5mm;display:flex;flex-direction:column;page-break-after:always;break-after:page;background:#fff;';
      const titulo = document.createElement('header');
      titulo.style.cssText = 'text-align:center;line-height:1.35;margin:0 0 7mm;';
      encabezado.forEach((linea, j) => {
        const p = document.createElement('div');
        p.textContent = linea;
        p.style.cssText = 'font-size:9pt;font-weight:' + (j === 3 ? 'normal' : 'bold') + ';font-style:' + (j === 3 ? 'italic' : 'normal') + ';';
        titulo.appendChild(p);
      });
      const h = document.createElement('div');
      h.textContent = 'ANEXO I — REGISTRO FOTOGRÁFICO';
      h.style.cssText = 'font-size:12pt;font-weight:bold;margin-top:3mm;';
      titulo.appendChild(h);
      pagina.appendChild(titulo);
      for (let j = i; j < Math.min(i + 2, fotos.length); j++) {
        const foto = fotos[j];
        const bloque = document.createElement('article');
        bloque.style.cssText = 'height:112mm;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:2mm 0 5mm;overflow:hidden;';
        const imagen = document.createElement('img');
        imagen.src = foto.dataUrl;
        imagen.alt = 'Fotografía pericial ' + (j + 1);
        imagen.style.cssText = 'display:block;width:166mm;height:83mm;object-fit:contain;background:#fff;';
        bloque.appendChild(imagen);
        const placa = document.createElement('div');
        placa.textContent = 'PLACA N° ' + (j + 1) + ':';
        placa.style.cssText = 'font-size:10pt;font-weight:bold;text-align:center;margin-top:2mm;';
        bloque.appendChild(placa);
        const epigrafe = document.createElement('div');
        epigrafe.textContent = String(foto.epigrafe || 'Sin epígrafe') + (foto.vehiculoId ? ' · ' + String(foto.vehiculoId) : '');
        epigrafe.style.cssText = 'font-size:10pt;text-align:center;max-width:166mm;line-height:1.3;margin-top:1mm;';
        bloque.appendChild(epigrafe);
        pagina.appendChild(bloque);
      }
      paginas.push(pagina);
      contenedor.appendChild(pagina);
    }
    document.body.appendChild(contenedor);
    try {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const imagenes = Array.from(contenedor.querySelectorAll('img'));
      if (!contenedor.getBoundingClientRect().width || !imagenes.length || imagenes.some(img => !img.complete || !img.naturalWidth)) {
        throw new Error('El índice fotográfico no terminó de renderizar sus imágenes. No se creó un PDF incompleto.');
      }
      const blob = await global.html2pdf().set({
        margin: [10, 10, 10, 10],
        filename: 'Indice_Fotografico.pdf',
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 1.5, useCORS: true, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
        pagebreak: { mode: ['css', 'legacy'], before: '.pagina-indice-fotografico:not(:first-child)' }
      }).from(contenedor).outputPdf('blob');
      await validarPDF(blob, 'índice fotográfico');
      return blob;
    } finally {
      contenedor.remove();
    }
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

  async function crearArchivoFotografico(idPericia = null, estadoExterno = null) {
    const estado = estadoExterno || document.getElementById('estadoArchivoFotografico');
    const informar = mensaje => { if (estado) estado.textContent = mensaje; };
    if (typeof db === 'undefined' || !db) throw new Error('La base local todavía no está disponible.');

    // Desde el editor se confirma el guardado actual. Desde la Base de Datos
    // se exporta directamente el ID elegido, sin alterar la pericia abierta.
    let idObjetivo = idPericia;
    if (idObjetivo == null) {
      if (typeof guardarEnBD !== 'function') throw new Error('No está disponible el guardado de la pericia.');
      informar('Confirmando el último guardado…');
      const guardado = await guardarEnBD(true);
      if (!guardado || typeof informeActualId === 'undefined' || informeActualId == null) {
        throw new Error('Primero completá y guardá la pericia. No se creó ningún archivo.');
      }
      idObjetivo = informeActualId;
    }
    if (!global.crypto?.subtle) throw new Error('Se requiere HTTPS para verificar la integridad de las fotografías.');

    informar('Recuperando registro y originales…');
    const { registro, adjuntos } = await leerRegistroYAdjuntos(idObjetivo);
    const registroHidratado = global.AutoPeritIAAdjuntosLocales
      ? await global.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(db, registro, { incluirOriginales: false })
      : registro;
    const fotos = Array.isArray(registro.fotos) ? registro.fotos : [];
    if (!fotos.length) throw new Error('Esta pericia todavía no tiene fotografías.');
    await asegurarMotorPDF();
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
      const claveOriginal = foto?.referenciasAdjuntos?.['foto-original'];
      const adjuntoOriginal = claveOriginal ? mapaAdjuntos.get(claveOriginal) : null;
      if (adjuntoOriginal?.sha256 && sha256.toLowerCase() !== String(adjuntoOriginal.sha256).toLowerCase()) {
        throw new Error('Falló la verificación SHA-256 de la fotografía original ' + (i + 1) + '. No se generó el ZIP.');
      }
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
    const pdfInforme = await crearPDFInforme(registro);
    informar('Generando índice fotográfico PDF…');
    const pdfIndice = await crearPDFIndice(fotosIndice);
    informar('Generando nota de elevación PDF…');
    const pdfElevacion = await crearPDFElevacion(registro, anio);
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
      { nombre: 'Informe/Informe_Tecnico_COP-' + cop + '.pdf', blob: pdfInforme },
      { nombre: 'Nota_Elevacion_COP-' + cop + '.pdf', blob: pdfElevacion },
      { nombre: 'Indice_Fotografico_COP-' + cop + '.pdf', blob: pdfIndice }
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
    informar('ZIP generado: ' + fotos.length + ' originales verificados, 3 PDF y JSON completo · ' + (zip.size / 1024 / 1024).toFixed(2) + ' MB.');
    return { nombre: nombreZIP, cantidad: fotos.length, bytes: zip.size };
  }

  async function crearArchivoFotograficoPericial(idPericia = null, estadoExterno = null, botonExterno = null) {
    const boton = botonExterno || (idPericia == null ? document.getElementById('btnCrearArchivoFotografico') : null);
    if (boton?.disabled) return;
    if (boton) boton.disabled = true;
    const estado = estadoExterno || document.getElementById('estadoArchivoFotografico');
    try {
      await crearArchivoFotografico(idPericia, estado);
    } catch (error) {
      console.error('No se pudo crear el Archivo Fotográfico Pericial:', error);
      const mensaje = 'No se generó el archivo: ' + String(error?.message || error);
      if (estado) estado.textContent = mensaje;
      alert('No se pudo crear el Archivo Fotográfico Pericial.\\n\\n' + String(error?.message || error));
    } finally {
      if (boton) boton.disabled = false;
    }
  }
  global.crearArchivoFotograficoPericial = crearArchivoFotograficoPericial;
})(window);
