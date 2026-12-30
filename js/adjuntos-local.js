/* Almacenamiento binario local de AutoPeritIA.
 * Capa preparada para una migración incremental: no altera registros existentes
 * hasta que una operación de negocio la invoque explícitamente.
 */
(function instalarAdjuntosLocales(global) {
  'use strict';

  const STORE = 'adjuntos';
  const MIME_PERMITIDOS = /^image\/(?:jpeg|png|webp)$/i;
  const cacheAdjuntosMemoria = new Map();
  const CACHE_ADJUNTOS_MAX_ENTRADAS = 50;
  const CACHE_ADJUNTOS_MAX_BYTES = 24 * 1024 * 1024;
  let cacheAdjuntosBytes = 0;

  function quitarDeCacheAdjuntos(clave) {
    const anterior = cacheAdjuntosMemoria.get(clave);
    if (!anterior) return;
    cacheAdjuntosBytes = Math.max(0, cacheAdjuntosBytes - anterior.peso);
    cacheAdjuntosMemoria.delete(clave);
  }

  function cachearAdjunto(clave, origen, adjunto) {
    // No conservar Data URL: son cadenas grandes que duplican en memoria
    // el contenido binario. La caché retiene únicamente Blob/File por identidad.
    quitarDeCacheAdjuntos(clave);
    if (!(origen instanceof Blob) || !(adjunto?.blob instanceof Blob)) return;
    const peso = Math.max(0, Number(adjunto.tamano) || adjunto.blob.size || 0);
    if (!peso || peso > CACHE_ADJUNTOS_MAX_BYTES) return;

    cacheAdjuntosMemoria.set(clave, { origen, adjunto, peso });
    cacheAdjuntosBytes += peso;
    // Límite combinado de entradas y bytes para no retener originales
    // fotográficos de manera desproporcionada en teléfonos.
    while (cacheAdjuntosMemoria.size > CACHE_ADJUNTOS_MAX_ENTRADAS ||
           cacheAdjuntosBytes > CACHE_ADJUNTOS_MAX_BYTES) {
      const masAntigua = cacheAdjuntosMemoria.keys().next().value;
      if (masAntigua === undefined) break;
      quitarDeCacheAdjuntos(masAntigua);
    }
  }

  function clonarRegistro(registro) {
    // Blob/File es inmutable: se conserva la referencia para que los guardados
    // consecutivos reconozcan el mismo original y no recalculen su SHA-256.
    // El resto del registro se clona para aislar las mutaciones de persistencia.
    const vistos = new WeakMap();
    const clonar = valor => {
      if (!valor || typeof valor !== 'object') return valor;
      if (valor instanceof Blob) return valor;
      if (valor instanceof Date) return new Date(valor.getTime());
      if (vistos.has(valor)) return vistos.get(valor);
      if (Array.isArray(valor)) {
        const copia = [];
        vistos.set(valor, copia);
        valor.forEach(item => copia.push(clonar(item)));
        return copia;
      }
      const copia = {};
      vistos.set(valor, copia);
      Object.keys(valor).forEach(clave => { copia[clave] = clonar(valor[clave]); });
      return copia;
    };
    return clonar(registro);
  }

  function claveAdjunto(idPericia, rol, idElemento) {
    return [String(idPericia), String(rol), String(idElemento ?? 'principal')]
      .map(valor => encodeURIComponent(valor))
      .join('|');
  }

  function claveNumeracionCOP(registro) {
    const cop = String(registro?.numInforme ?? '')
      .trim().toLocaleUpperCase('es-AR').replace(/\s+/g, ' ');
    if (!cop) return '';
    const fecha = String(registro?.fechaInformeInput || '').trim();
    const anio = String(registro?.anioNumeracionCOP ||
      fecha.match(/^(\d{4})-\d{2}-\d{2}$/)?.[1] ||
      new Date().getFullYear());
    let periodo = String(registro?.periodoNumeracionCOP ?? '').trim();
    if (!periodo) {
      try { periodo = String(localStorage.getItem(window.autoperitiaStorageKey ? window.autoperitiaStorageKey('autoperitia_periodo_cop_' + anio) : 'autoperitia_periodo_cop_' + anio) || '1').trim() || '1'; }
      catch (_) { periodo = '1'; }
    }
    return [cop, anio, periodo].join('|');
  }

  function normalizarMime(mime) {
    const valor = String(mime || '').trim().toLowerCase();
    return valor === 'image/jpg' ? 'image/jpeg' : valor;
  }

  async function dataUrlABlob(dataUrl) {
    if (typeof dataUrl !== 'string') throw new Error('El anexo no contiene una imagen válida.');
    const normalizado = dataUrl.replace(/[\r\n]/g, '');
    const coincidencia = normalizado.match(/^data:(image\/(?:jpe?g|png|webp));base64,[a-z0-9+/]+={0,2}$/i);
    const mime = normalizarMime(coincidencia?.[1]);
    if (!coincidencia || !MIME_PERMITIDOS.test(mime)) {
      throw new Error('El anexo contiene un Data URL inválido o un formato no admitido.');
    }
    // El decodificador nativo evita las copias binarias adicionales que generaban
    // atob() + Uint8Array durante la importación de fotografías grandes.
    const respuesta = await fetch(normalizado);
    if (!respuesta.ok) throw new Error('No se pudo decodificar el anexo fotográfico.');
    const blob = await respuesta.blob();
    if (normalizarMime(blob.type) !== mime || !blob.size) {
      throw new Error('El anexo fotográfico está vacío o su formato no coincide.');
    }
    return blob;
  }

  function leerBlobComo(blob, tipo) {
    return new Promise((resolve, reject) => {
      if (!(blob instanceof Blob)) {
        reject(new Error('El anexo binario no está disponible o está dañado.'));
        return;
      }
      const lector = new FileReader();
      lector.onload = () => resolve(lector.result);
      lector.onerror = () => reject(lector.error || new Error('No se pudo leer el anexo binario.'));
      if (tipo === 'arraybuffer') lector.readAsArrayBuffer(blob);
      else lector.readAsDataURL(blob);
    });
  }

  async function calcularHuellaBlob(blob) {
    if (!global.crypto?.subtle) {
      throw new Error('No se puede verificar el anexo: se requiere un contexto HTTPS con SHA-256.');
    }
    const bytes = await leerBlobComo(blob, 'arraybuffer');
    const digest = await global.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function crearAdjunto(idPericia, rol, idElemento, dataUrl) {
    const clave = claveAdjunto(idPericia, rol, idElemento);
    const cache = cacheAdjuntosMemoria.get(clave);
    if (cache && cache.origen === dataUrl) return cache.adjunto;
    const blob = dataUrl instanceof Blob ? dataUrl : await dataUrlABlob(dataUrl);
    const mime = normalizarMime(blob.type);
    if (!MIME_PERMITIDOS.test(mime)) {
      throw new Error('El anexo tiene un formato no admitido. Utilizá JPG, PNG o WEBP.');
    }
    const sha256 = await calcularHuellaBlob(blob);
    const adjunto = {
      clave,
      periciaId: String(idPericia),
      rol,
      elementoId: String(idElemento ?? 'principal'),
      mimeType: mime,
      tamano: blob.size,
      sha256,
      actualizadoEn: Date.now(),
      blob
    };
    cachearAdjunto(clave, dataUrl, adjunto);
    return adjunto;
  }

  async function prepararRegistroParaPersistencia(registro, opciones = {}) {
    if (!registro || registro.id == null) throw new Error('No se puede preparar un registro sin identificador.');
    // Copia superficial: las Data URL pueden ocupar cientos de MB. Clonar
    // recursivamente el registro duplicaba todas las cadenas Base64 antes de
    // convertirlas a Blob. Los únicos objetos que se modifican aquí (fotos y
    // referencias) se copian individualmente durante el recorrido.
    const preparado = { ...registro };
    const referenciasPrevias = Number(preparado.versionAlmacenamientoAdjuntos) === 1
      ? (preparado.referenciasAdjuntos || {})
      : {};
    const adjuntos = [];
    const referencias = { version: 1 };
    const idsFoto = new Set();

    if (Array.isArray(preparado.fotos)) {
      const fotosPreparadas = [];
      // Procesa una fotografía por vez para limitar memoria y trabajo simultáneo
      // en teléfonos; el caché evita recalcular originales que no cambiaron.
      for (let indice = 0; indice < preparado.fotos.length; indice++) {
        const fotoOrigen = registro.fotos[indice] || {};
        const foto = { ...fotoOrigen };
        let fotoId = String(foto.id ?? ('indice-' + indice));
        if (idsFoto.has(fotoId)) fotoId = fotoId + '-indice-' + indice;
        idsFoto.add(fotoId);
        const refsFoto = { ...(foto.referenciasAdjuntos || {}) };
        for (const [campo, rol] of [['dataUrl', 'foto-preview'], ['dataUrlOriginal', 'foto-original']]) {
          const valor = campo === 'dataUrlOriginal'
            ? (foto.dataUrlOriginal || foto.blobOriginal)
            : foto[campo];
          if (valor == null || valor === '') {
            if (campo === 'dataUrl' && !refsFoto[rol]) {
              throw new Error('La fotografía ' + (indice + 1) + ' no contiene su vista optimizada.');
            }
            // Una referencia original no hidratada se conserva: el guardado no
            // debe borrar ni reemplazar el Blob original por ausencia de Data URL.
            continue;
          }
          const adjunto = await crearAdjunto(registro.id, rol, fotoId, valor);
          adjuntos.push(adjunto);
          if (opciones.liberarDataUrlOrigen && fotoOrigen && typeof fotoOrigen === 'object') {
            delete fotoOrigen[campo];
            if (campo === 'dataUrlOriginal') delete fotoOrigen.blobOriginal;
          }
          refsFoto[rol] = adjunto.clave;
          delete foto[campo];
          if (campo === 'dataUrlOriginal') delete foto.blobOriginal;
        }
        foto.referenciasAdjuntos = refsFoto;
        fotosPreparadas.push(foto);
      }
      preparado.fotos = fotosPreparadas;
    }

    for (const [campo, rol, propiedad] of [
      ['croquisFijadoDataUrl', 'croquis-fijado', 'croquisFijado'],
      ['fondoPlanoDataUrl', 'fondo-plano', 'fondoPlano']
    ]) {
      const valor = preparado[campo];
      if (valor) {
        const adjunto = await crearAdjunto(registro.id, rol, 'principal', valor);
        adjuntos.push(adjunto);
        if (opciones.liberarDataUrlOrigen) delete registro[campo];
        referencias[propiedad] = adjunto.clave;
      }
      delete preparado[campo];
    }

    preparado.referenciasAdjuntos = {
      ...referenciasPrevias,
      ...referencias,
      version: 1
    };
    preparado.versionAlmacenamientoAdjuntos = 1;
    return { registro: preparado, adjuntos };
  }

  function reubicarRegistroPreparado(preparado, nuevoId) {
    if (!preparado?.registro || !Array.isArray(preparado.adjuntos)) {
      throw new Error('No se puede reubicar un paquete de adjuntos incompleto.');
    }
    const idAnterior = String(preparado.registro.id);
    const idNuevo = String(nuevoId);
    if (!idNuevo) throw new Error('El nuevo identificador de pericia está vacío.');
    if (idAnterior === idNuevo) return preparado;

    const claves = new Map();
    const adjuntos = preparado.adjuntos.map(adjunto => {
      const claveNueva = claveAdjunto(idNuevo, adjunto.rol, adjunto.elementoId);
      claves.set(adjunto.clave, claveNueva);
      return { ...adjunto, clave: claveNueva, periciaId: idNuevo };
    });
    const registro = clonarRegistro(preparado.registro);
    registro.id = nuevoId;
    const reubicarReferencia = clave => {
      if (!clave) return clave;
      const claveNueva = claves.get(clave);
      if (!claveNueva) {
        throw new Error('No se puede reubicar la pericia: falta el archivo binario asociado a una de sus referencias.');
      }
      return claveNueva;
    };
    if (Array.isArray(registro.fotos)) {
      registro.fotos.forEach(foto => {
        const referencias = foto?.referenciasAdjuntos || {};
        Object.keys(referencias).forEach(rol => {
          referencias[rol] = reubicarReferencia(referencias[rol]);
        });
      });
    }
    const referenciasRegistro = registro.referenciasAdjuntos || {};
    ['croquisFijado', 'fondoPlano'].forEach(propiedad => {
      referenciasRegistro[propiedad] = reubicarReferencia(referenciasRegistro[propiedad]);
    });
    return { registro, adjuntos };
  }

  async function guardarRegistroAtomico(db, registro, validarExistentes) {
    if (!db || !db.objectStoreNames.contains(STORE)) {
      throw new Error('El almacén local de anexos no está inicializado. No se modificó la pericia.');
    }
    // Conversión y SHA se realizan antes de abrir la transacción: IndexedDB no
    // debe quedar inactiva mientras se esperan operaciones asíncronas.
    // Todos los caminos de guardado (edición, importación y sincronización)
    // calculan la misma clave que usa el índice persistente.
    const registroIndexado = { ...registro };
    const claveCOPRegistro = claveNumeracionCOP(registroIndexado);
    if (claveCOPRegistro) registroIndexado._claveUnicidadCOP = claveCOPRegistro;
    else delete registroIndexado._claveUnicidadCOP;
    const preparado = await prepararRegistroParaPersistencia(registroIndexado);
    const tx = db.transaction(['informes', STORE], 'readwrite');
    const storeInformes = tx.objectStore('informes');
    const storeAdjuntos = tx.objectStore(STORE);
    const anteriores = storeAdjuntos.index('periciaId').getAll(IDBKeyRange.only(String(registro.id)));
    // La validación de unicidad necesita únicamente identidad y numeración.
    // No cargar todos los informes completos: pueden contener cientos de fotos,
    // croquis y metadatos que no intervienen en esta comprobación.
    const existentes = [];
    let anterioresListos = false;
    let existentesListos = false;
    let aplicacionIniciada = false;
    let rechazoValidacion = false;
    let errorOperacion = null;

    const claveCOP = typeof registro._claveUnicidadCOP === 'string'
      ? registro._claveUnicidadCOP
      : '';
    const indiceCOP = storeInformes.indexNames.contains('claveUnicidadCOP')
      ? storeInformes.index('claveUnicidadCOP')
      : null;

    if (claveCOP && indiceCOP) {
      // Camino rápido: consulta únicamente los registros con la misma clave COP.
      const consultaCOP = indiceCOP.getAll(IDBKeyRange.only(claveCOP));
      consultaCOP.onsuccess = () => {
        (consultaCOP.result || []).forEach(item => existentes.push({
          id: item.id,
          numInforme: item.numInforme,
          anioNumeracionCOP: item.anioNumeracionCOP,
          periodoNumeracionCOP: item.periodoNumeracionCOP,
          fechaInformeInput: item.fechaInformeInput,
          idConflictoOrigen: item.idConflictoOrigen
        }));
        existentesListos = true;
        aplicar();
      };
      consultaCOP.onerror = () => {
        errorOperacion = consultaCOP.error || new Error('No se pudo consultar el índice de numeración COP.');
        try { tx.abort(); } catch (_) {}
      };
    } else {
      // Compatibilidad transitoria con bases previas a la creación del índice.
      const cursorExistentes = storeInformes.openCursor();
      cursorExistentes.onsuccess = evento => {
        const cursor = evento.target.result;
        if (!cursor) {
          existentesListos = true;
          aplicar();
          return;
        }
        const item = cursor.value || {};
        existentes.push({
          id: item.id,
          numInforme: item.numInforme,
          anioNumeracionCOP: item.anioNumeracionCOP,
          periodoNumeracionCOP: item.periodoNumeracionCOP,
          fechaInformeInput: item.fechaInformeInput,
          idConflictoOrigen: item.idConflictoOrigen
        });
        cursor.continue();
      };
      cursorExistentes.onerror = () => {
        errorOperacion = cursorExistentes.error || new Error('No se pudieron comprobar las pericias existentes.');
        try { tx.abort(); } catch (_) {}
      };
    }

    const aplicar = () => {
      if (aplicacionIniciada || !anterioresListos || !existentesListos) return;
      aplicacionIniciada = true;
      try {
        if (typeof validarExistentes === 'function' && validarExistentes(existentes) === false) {
          rechazoValidacion = true;
          try { tx.abort(); } catch (_) {}
          return;
        }
        const clavesConservadas = new Set();
        (preparado.registro.fotos || []).forEach(foto => {
          Object.values(foto?.referenciasAdjuntos || {}).forEach(clave => {
            if (clave) clavesConservadas.add(clave);
          });
        });
        Object.values(preparado.registro.referenciasAdjuntos || {}).forEach(clave => {
          if (typeof clave === 'string' && clave) clavesConservadas.add(clave);
        });
        (anteriores.result || []).forEach(adjunto => {
          if (!clavesConservadas.has(adjunto.clave)) storeAdjuntos.delete(adjunto.clave);
        });
        preparado.adjuntos.forEach(adjunto => storeAdjuntos.put(adjunto));
        storeInformes.put(preparado.registro);
      } catch (error) {
        errorOperacion = error;
        try { tx.abort(); } catch (_) {}
      }
    };

    anteriores.onsuccess = () => { anterioresListos = true; aplicar(); };
    anteriores.onerror = () => {
      errorOperacion = anteriores.error || new Error('No se pudieron consultar los anexos anteriores.');
      try { tx.abort(); } catch (_) {}
    };

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve({ guardado: true, registro: preparado.registro });
      tx.onerror = () => reject(errorOperacion || tx.error || new Error('No se pudo guardar la pericia y sus anexos.'));
      tx.onabort = () => {
        if (rechazoValidacion) {
          resolve({ guardado: false, registro: preparado.registro });
          return;
        }
        reject(errorOperacion || tx.error || new Error('Se canceló el guardado atómico de la pericia.'));
      };
    });
  }

  async function leerAdjuntosPorPericia(db, registros) {
    const ids = [...new Set((Array.isArray(registros) ? registros : [])
      .filter(registro => Number(registro?.versionAlmacenamientoAdjuntos) === 1)
      .map(registro => String(registro.id)))];
    if (!ids.length) return new Map();
    if (!db || !db.objectStoreNames.contains(STORE)) {
      throw new Error('No está disponible el almacén de anexos para recuperar esta pericia.');
    }

    const tx = db.transaction([STORE], 'readonly');
    const indice = tx.objectStore(STORE).index('periciaId');
    const resultado = new Map();
    await new Promise((resolve, reject) => {
      let errorLectura = null;
      ids.forEach(id => {
        const req = indice.getAll(IDBKeyRange.only(id));
        req.onsuccess = () => resultado.set(id, req.result || []);
        req.onerror = () => {
          errorLectura = req.error || new Error('No se pudieron leer los anexos de la pericia.');
          try { tx.abort(); } catch (_) {}
          reject(errorLectura);
        };
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(errorLectura || tx.error || new Error('No se pudieron confirmar los anexos leídos.'));
      tx.onabort = () => reject(errorLectura || tx.error || new Error('Se canceló la lectura de anexos.'));
    });
    return resultado;
  }

  async function hidratarRegistroConAdjuntos(registro, adjuntos, opciones = {}) {
    if (!registro) return null;
    if (Number(registro.versionAlmacenamientoAdjuntos) !== 1) return clonarRegistro(registro);
    const mapa = new Map((adjuntos || []).map(adjunto => [adjunto.clave, adjunto]));
    const recuperar = async clave => {
      if (!clave) return null;
      const adjunto = mapa.get(clave);
      if (!adjunto || !(adjunto.blob instanceof Blob) ||
          adjunto.blob.size !== Number(adjunto.tamano) ||
          !MIME_PERMITIDOS.test(normalizarMime(adjunto.mimeType)) ||
          normalizarMime(adjunto.blob.type) !== normalizarMime(adjunto.mimeType)) {
        throw new Error('Falta un anexo o su metadata no coincide. La pericia no se abrió parcialmente.');
      }
      const huella = await calcularHuellaBlob(adjunto.blob);
      if (huella.toLowerCase() !== String(adjunto.sha256 || '').toLowerCase()) {
        throw new Error('La verificación SHA-256 de un anexo falló. La pericia no se abrió parcialmente.');
      }
      const dataUrl = await leerBlobComo(adjunto.blob, 'dataurl');
      return dataUrl;
    };

    const resultado = clonarRegistro(registro);
    if (!resultado.referenciasAdjuntos || resultado.referenciasAdjuntos.version !== 1) {
      throw new Error('Las referencias de anexos de la pericia están incompletas.');
    }
    if (Array.isArray(resultado.fotos)) {
      for (const foto of resultado.fotos) {
        const refs = foto.referenciasAdjuntos || {};
        // La apertura recupera solo la vista optimizada. El original permanece
        // como Blob en IndexedDB y su referencia viaja con la fotografía.
        foto.dataUrl = await recuperar(refs['foto-preview']);
        if (!foto.dataUrl) throw new Error('Una fotografía no tiene vista optimizada asociada.');
        if (opciones.incluirOriginales && refs['foto-original']) {
          foto.dataUrlOriginal = await recuperar(refs['foto-original']);
        }
      }
    }
    const refs = resultado.referenciasAdjuntos;
    resultado.croquisFijadoDataUrl = await recuperar(refs.croquisFijado);
    resultado.fondoPlanoDataUrl = await recuperar(refs.fondoPlano);
    return resultado;
  }

  async function hidratarRegistroDesdeAdjuntos(db, registro, opciones = {}) {
    if (!registro) return null;
    if (Number(registro.versionAlmacenamientoAdjuntos) !== 1) return clonarRegistro(registro);
    const adjuntos = await leerAdjuntosPorPericia(db, [registro]);
    return hidratarRegistroConAdjuntos(registro, adjuntos.get(String(registro.id)) || [], opciones);
  }

  async function hidratarRegistrosDesdeAdjuntos(db, registros, opciones = {}) {
    if (!Array.isArray(registros)) throw new Error('La lista de pericias para hidratar no es válida.');
    const salida = [];
    // La lectura binaria también se limita por bloque: no acumular en un único
    // Map los Blobs de todas las pericias antes de empezar a convertirlos.
    // Dos pericias por bloque limitan la conversión simultánea de originales
    // (SHA-256 + Data URL) y reducen picos de memoria en móviles.
    for (let inicio = 0; inicio < registros.length; inicio += 2) {
      const bloque = registros.slice(inicio, inicio + 2);
      const adjuntos = await leerAdjuntosPorPericia(db, bloque);
      const hidratados = await Promise.all(bloque.map(registro =>
        Number(registro?.versionAlmacenamientoAdjuntos) === 1
          ? hidratarRegistroConAdjuntos(registro, adjuntos.get(String(registro.id)) || [], opciones)
          : clonarRegistro(registro)
      ));
      salida.push(...hidratados);
      adjuntos.clear();
    }
    return salida;
  }

  async function hidratarOriginalesDeRegistroDesdeAdjuntos(db, registro) {
    if (!registro || Number(registro.versionAlmacenamientoAdjuntos) !== 1 ||
        !Array.isArray(registro.fotos)) return clonarRegistro(registro);
    const adjuntos = await leerAdjuntosPorPericia(db, [registro]);
    const mapa = new Map((adjuntos.get(String(registro.id)) || []).map(adjunto => [adjunto.clave, adjunto]));
    const resultado = clonarRegistro(registro);
    for (const foto of resultado.fotos) {
      if (typeof foto.dataUrlOriginal === 'string' && foto.dataUrlOriginal) continue;
      const clave = foto.referenciasAdjuntos?.['foto-original'];
      if (!clave) continue;
      const adjunto = mapa.get(clave);
      if (!adjunto || !(adjunto.blob instanceof Blob) ||
          adjunto.blob.size !== Number(adjunto.tamano) ||
          !MIME_PERMITIDOS.test(normalizarMime(adjunto.mimeType)) ||
          normalizarMime(adjunto.blob.type) !== normalizarMime(adjunto.mimeType)) {
        throw new Error('Falta el original de una fotografía o su metadata no coincide.');
      }
      const huella = await calcularHuellaBlob(adjunto.blob);
      if (huella.toLowerCase() !== String(adjunto.sha256 || '').toLowerCase()) {
        throw new Error('La verificación SHA-256 de un original fotográfico falló.');
      }
      foto.dataUrlOriginal = await leerBlobComo(adjunto.blob, 'dataurl');
    }
    return resultado;
  }

  function limpiarCacheMemoria() {
    cacheAdjuntosMemoria.clear();
    cacheAdjuntosBytes = 0;
  }

  function eliminarAdjuntosEnTransaccion(tx, idPericia) {
    if (!tx?.objectStoreNames?.contains?.(STORE)) {
      throw new Error('La transacción no incluye el almacén de anexos; no se eliminó ningún archivo.');
    }
    const store = tx.objectStore(STORE);
    if (!store.indexNames?.contains?.('periciaId')) {
      throw new Error('El almacén de anexos no tiene el índice periciaId; no se eliminó ningún archivo.');
    }
    const req = store.index('periciaId').getAllKeys(IDBKeyRange.only(String(idPericia)));
    req.onsuccess = () => (req.result || []).forEach(clave => store.delete(clave));
    return req;
  }

  global.AutoPeritIAAdjuntosLocales = Object.freeze({
    STORE,
    claveAdjunto,
    dataUrlABlob,
    calcularHuellaBlob,
    prepararRegistroParaPersistencia,
    guardarRegistroAtomico,
    reubicarRegistroPreparado,
    hidratarRegistroDesdeAdjuntos,
    hidratarRegistrosDesdeAdjuntos,
    hidratarOriginalesDeRegistroDesdeAdjuntos,
    limpiarCacheMemoria,
    eliminarAdjuntosEnTransaccion
  });
})(window);
