// Importación local de modelos DOCX/PDF. El archivo se procesa en el navegador y no se envía a Firebase.
(function () {
  'use strict';

  const MAX_FILE_BYTES = 12 * 1024 * 1024;
  const MAX_TEXT_CHARS = 30000;
  const $ = id => document.getElementById(id);

  function cargarBiblioteca(urls, disponible) {
    if (disponible()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let indice = 0;
      const intentar = () => {
        if (disponible()) return resolve();
        if (indice >= urls.length) return reject(new Error('No se pudo cargar el lector de documentos. Revisá la conexión.'));
        const script = document.createElement('script');
        script.src = urls[indice++];
        script.async = true;
        script.onload = () => disponible() ? resolve() : intentar();
        script.onerror = intentar;
        document.head.appendChild(script);
      };
      intentar();
    });
  }

  async function leerDOCX(buffer) {
    await cargarBiblioteca([
      'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js',
      'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js'
    ], () => Boolean(window.mammoth?.extractRawText));
    const resultado = await window.mammoth.extractRawText({ arrayBuffer: buffer });
    return resultado.value || '';
  }

  async function leerPDF(buffer) {
    await cargarBiblioteca([
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'
    ], () => Boolean(window.pdfjsLib?.getDocument));
    const pdfjs = window.pdfjsLib;
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const documento = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
    const paginas = [];
    for (let numero = 1; numero <= documento.numPages; numero++) {
      const pagina = await documento.getPage(numero);
      const contenido = await pagina.getTextContent();
      const lineas = [];
      contenido.items.forEach(item => {
        if (!item.str || !item.str.trim()) return;
        const y = Math.round(item.transform?.[5] || 0);
        let linea = lineas.find(fila => Math.abs(fila.y - y) <= 2);
        if (!linea) {
          linea = { y, items: [] };
          lineas.push(linea);
        }
        linea.items.push({ x: item.transform?.[4] || 0, text: item.str });
      });
      const texto = lineas.sort((a, b) => b.y - a.y).map(linea =>
        linea.items.sort((a, b) => a.x - b.x).map(item => item.text).join(' ')
      ).join('\n');
      paginas.push(texto);
    }
    return paginas.join('\n\n');
  }

  function normalizarTexto(texto) {
    return String(texto || '')
      .replace(/\r/g, '')
      .replace(/[\t\u00a0]+/g, ' ')
      .replace(/[ ]+\n/g, '\n')
      .replace(/\n[ ]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function clasificarEncabezado(linea) {
    const s = linea.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (/encabezado|membrete|caratula|datos institucionales|dependencia|organismo/.test(s)) return 'encabezado';
    if (/remision|elevacion|sugerencia|destinatario|giro de actuaciones/.test(s)) return 'remision';
    if (/elementos ofrecidos|objeto de pericia|puntos de pericia|objeto del informe|inspeccion tecnica|desarrollo pericial/.test(s)) return 'objetos';
    return '';
  }

  function sugerirAsignacion(texto) {
    const lineas = normalizarTexto(texto).split('\n');
    const bloques = { encabezado: [], objetos: [], remision: [] };
    const primeraSeccion = lineas.findIndex(linea => Boolean(clasificarEncabezado(linea)));
    if (primeraSeccion < 0) {
      return {
        encabezado: '',
        objetos: lineas.join('\n').slice(0, 10000),
        remision: '',
        advertencia: 'No se reconocieron títulos de sección con suficiente certeza. El texto completo se ubicó provisionalmente en «Objetos / desarrollo» para que lo distribuyas manualmente.'
      };
    }
    bloques.encabezado.push(...lineas.slice(0, primeraSeccion));
    let actual = 'encabezado';
    let detectados = 0;
    lineas.slice(primeraSeccion).forEach(linea => {
      const categoria = clasificarEncabezado(linea);
      if (categoria) {
        actual = categoria;
        detectados++;
      }
      bloques[actual].push(linea);
    });
    return {
      encabezado: bloques.encabezado.join('\n').trim().slice(0, 10000),
      objetos: bloques.objetos.join('\n').trim().slice(0, 10000),
      remision: bloques.remision.join('\n').trim().slice(0, 10000),
      advertencia: 'Se detectaron ' + detectados + ' encabezados posibles. Revisá y corregí cada campo antes de crear el modelo.'
    };
  }

  function mostrarAsignacion(asignacion, nombreArchivo) {
    $('importTplEncabezado').value = asignacion.encabezado;
    $('importTplObjetos').value = asignacion.objetos;
    $('importTplRemision').value = asignacion.remision;
    $('nombreModeloDocumento').value = $('nombreModeloDocumento').value.trim() ||
      nombreArchivo.replace(/\.(docx|pdf)$/i, '').slice(0, 100);
    $('estadoImportadorModelo').textContent = asignacion.advertencia;
    $('resultadoImportadorModelo').hidden = false;
    $('crearModeloDesdeDocumento').disabled = false;
  }

  async function procesarArchivo(evento) {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!archivo) return;
    $('resultadoImportadorModelo').hidden = true;
    $('crearModeloDesdeDocumento').disabled = true;
    const extension = archivo.name.split('.').pop().toLowerCase();
    if (!['docx', 'pdf'].includes(extension)) {
      $('estadoImportadorModelo').textContent = 'Formato no admitido. Seleccioná un documento DOCX o PDF.';
      return;
    }
    if (archivo.size > MAX_FILE_BYTES) {
      $('estadoImportadorModelo').textContent = 'El archivo supera el máximo de 12 MB.';
      return;
    }
    $('estadoImportadorModelo').textContent = 'Leyendo el documento localmente…';
    try {
      const buffer = await archivo.arrayBuffer();
      const texto = normalizarTexto(extension === 'docx' ? await leerDOCX(buffer) : await leerPDF(buffer));
      if (!texto) throw new Error('No se encontró texto seleccionable. Si el PDF es un escaneo, primero necesitás OCR.');
      if (texto.length > MAX_TEXT_CHARS) {
        throw new Error('El documento contiene ' + texto.length.toLocaleString('es-AR') + ' caracteres. Para crear un modelo, seleccioná un formato más breve (máximo 30.000 caracteres) o prepará una versión con los apartados que querés reutilizar.');
      }
      $('vistaTextoExtraidoModelo').textContent = texto;
      $('nombreArchivoModelo').textContent = archivo.name + ' · ' + texto.length.toLocaleString('es-AR') + ' caracteres extraídos';
      mostrarAsignacion(sugerirAsignacion(texto), archivo.name);
    } catch (error) {
      console.error('Importación local de modelo:', error);
      $('estadoImportadorModelo').textContent = error?.message || 'No se pudo leer el documento.';
    }
  }

  function crearModelo() {
    const nombre = $('nombreModeloDocumento').value.trim();
    const plantillas = {
      encabezado: $('importTplEncabezado').value.trim(),
      objetos: $('importTplObjetos').value.trim(),
      remision: $('importTplRemision').value.trim()
    };
    try {
      if (!window.AutoPeritIAModelos?.importarDesdeDocumento) {
        throw new Error('La biblioteca de modelos todavía no está disponible. Recargá la aplicación.');
      }
      const modelo = window.AutoPeritIAModelos.importarDesdeDocumento(nombre, plantillas);
      $('estadoImportadorModelo').textContent = 'Modelo «' + modelo.nombre + '» creado y activado. Revisá sus textos en el editor antes de utilizarlo en un informe.';
      $('resultadoImportadorModelo').hidden = true;
      $('vistaTextoExtraidoModelo').textContent = '';
    } catch (error) {
      $('estadoImportadorModelo').textContent = error?.message || 'No se pudo crear el modelo.';
    }
  }

  async function leerTextoDocumento(archivo) {
    if (!archivo) throw new Error('Seleccioná un documento.');
    const extension = archivo.name.split('.').pop().toLowerCase();
    if (!['docx', 'pdf'].includes(extension)) throw new Error('Formato no admitido. Seleccioná DOCX o PDF.');
    if (archivo.size > MAX_FILE_BYTES) throw new Error('El archivo supera el máximo de 12 MB.');
    const buffer = await archivo.arrayBuffer();
    const texto = normalizarTexto(extension === 'docx' ? await leerDOCX(buffer) : await leerPDF(buffer));
    if (!texto) throw new Error('No se encontró texto seleccionable. Si el PDF es un escaneo, primero necesitás OCR.');
    if (texto.length > MAX_TEXT_CHARS) throw new Error('El documento supera el máximo de 30.000 caracteres extraídos.');
    return { texto, extension, nombre: archivo.name };
  }

  function inicializar() {
    $('archivoModeloDocumento')?.addEventListener('change', procesarArchivo);
    $('crearModeloDesdeDocumento')?.addEventListener('click', crearModelo);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inicializar, { once: true });
  else inicializar();
  window.AutoPeritIAImportador = Object.freeze({ procesar: procesarArchivo, sugerirAsignacion, leerTexto: leerTextoDocumento });
})();
