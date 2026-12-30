// Biblioteca de modelos personales, aislada por el prefijo de almacenamiento de cada cuenta.
(function () {
  'use strict';

  const KEY_MODELOS = 'autoperitia_modelos_periciales_v1';
  const KEY_ACTIVO = 'autoperitia_modelo_pericial_activo_v1';
  const KEY_PLANTILLAS = 'pericias_caba_templates_v6';
  const MAX_VERSIONES = 10;
  const MAX_MODELOS = 12;
  const MAX_TEXT_LENGTH = 10000;
  const MAX_CLOUD_BYTES = 750000;
  const KEY_SYNC = 'autoperitia_modelos_sync_at_v1';

  function validarListaModelos(modelos) {
    return Array.isArray(modelos) && modelos.length <= MAX_MODELOS &&
      modelos.every(modelo => modelo && typeof modelo.id === 'string' &&
        typeof modelo.nombre === 'string' && modelo.nombre.length <= 100 &&
        Array.isArray(modelo.versiones) && modelo.versiones.length > 0 &&
        modelo.versiones.length <= MAX_VERSIONES &&
        modelo.versiones.every(version => version && Number.isInteger(version.numero) &&
          validarPlantillas(version.plantillas)));
  }

  function combinarBibliotecas(locales, remotos) {
    const porId = new Map();
    [...locales, ...remotos].forEach(modelo => {
      const previo = porId.get(modelo.id);
      if (!previo) {
        porId.set(modelo.id, JSON.parse(JSON.stringify(modelo)));
        return;
      }
      const versiones = new Map();
      [...previo.versiones, ...modelo.versiones].forEach(version => {
        const actual = versiones.get(version.numero);
        if (!actual || String(version.fecha || '') >= String(actual.fecha || '')) {
          versiones.set(version.numero, JSON.parse(JSON.stringify(version)));
        }
      });
      const lista = [...versiones.values()].sort((a, b) => a.numero - b.numero).slice(-MAX_VERSIONES);
      const masNuevo = String(modelo.actualizadoEn || '') >= String(previo.actualizadoEn || '') ? modelo : previo;
      porId.set(modelo.id, {
        ...masNuevo,
        versiones: lista,
        actualizadoEn: [previo.actualizadoEn, modelo.actualizadoEn].filter(Boolean).sort().at(-1) || ''
      });
    });
    const resultado = [...porId.values()].sort((a, b) =>
      String(b.actualizadoEn || b.creadoEn || '').localeCompare(String(a.actualizadoEn || a.creadoEn || '')));
    if (resultado.length > MAX_MODELOS) {
      throw new Error('La combinación supera el límite de ' + MAX_MODELOS + ' modelos. Exportá o quitá modelos antes de sincronizar; no se eliminó ninguno.');
    }
    return resultado;
  }

  async function sincronizarModelosPersonales() {
    const estado = document.getElementById('estadoModeloPersonal');
    const boton = document.getElementById('sincronizarModelosPersonales');
    const nube = window.autoperitiaModelCloud;
    if (!nube || typeof nube.leer !== 'function' || typeof nube.guardar !== 'function') {
      if (estado) estado.textContent = 'La sincronización requiere una sesión autenticada y conexión con Firebase.';
      return;
    }
    if (boton) boton.disabled = true;
    if (estado) estado.textContent = 'Comprobando modelos de esta cuenta en la nube…';
    try {
      const locales = obtenerModelos();
      const activoLocal = obtenerModeloActivo();
      if (activoLocal) {
        const versionActiva = activoLocal.versiones[activoLocal.versiones.length - 1];
        if (JSON.stringify(versionActiva.plantillas) !== JSON.stringify(leerPlantillasActuales())) {
          throw new Error('Tenés cambios sin guardar en el editor. Guardá una nueva versión del modelo antes de sincronizar.');
        }
      }
      let combinados;
      if (typeof nube.fusionar === 'function') {
        combinados = await nube.fusionar(remotos => {
          if (!validarListaModelos(remotos)) {
            throw new Error('La biblioteca remota tiene un formato no reconocido. Se conservaron los modelos locales.');
          }
          const fusion = combinarBibliotecas(locales, remotos);
          const bytes = new TextEncoder().encode(JSON.stringify(fusion)).length;
          if (bytes > MAX_CLOUD_BYTES) {
            throw new Error('La biblioteca ocupa ' + Math.ceil(bytes / 1024) + ' KB. El límite seguro de sincronización es 750 KB; exportá modelos antiguos antes de continuar.');
          }
          return fusion;
        });
      } else {
        const remotos = await nube.leer();
        if (!validarListaModelos(remotos)) {
          throw new Error('La biblioteca remota tiene un formato no reconocido. Se conservaron los modelos locales.');
        }
        combinados = combinarBibliotecas(locales, remotos);
        const bytes = new TextEncoder().encode(JSON.stringify(combinados)).length;
        if (bytes > MAX_CLOUD_BYTES) {
          throw new Error('La biblioteca ocupa ' + Math.ceil(bytes / 1024) + ' KB. El límite seguro de sincronización es 750 KB; exportá modelos antiguos antes de continuar.');
        }
        await nube.guardar(combinados);
      }
      if (!guardarModelos(combinados)) throw new Error('No se pudo guardar la biblioteca combinada en este dispositivo.');
      localStorage.setItem(storageKey(KEY_SYNC), new Date().toISOString());
      renderizarModelosPersonales();
      const marca = document.getElementById('estadoUltimaSyncModelos');
      if (marca) marca.textContent = 'Última sincronización: ' + new Date().toLocaleString('es-AR');
      if (estado) estado.textContent = 'Sincronización completada. Se combinaron ' + combinados.length + ' modelos sin reemplazar versiones más recientes.';
    } catch (error) {
      console.error('Sincronización de modelos personales:', error);
      if (estado) estado.textContent = error?.message || 'No se pudo sincronizar la biblioteca.';
    } finally {
      if (boton) boton.disabled = false;
    }
  }

  function importarDesdeDocumento(nombre, plantillas) {
    if (!validarPlantillas(plantillas)) throw new Error('El documento no produjo una estructura de modelo válida.');
    const modelos = obtenerModelos();
    if (modelos.length >= MAX_MODELOS) throw new Error('La biblioteca admite hasta ' + MAX_MODELOS + ' modelos. Exportá uno antes de importar otro.');
    const ahora = new Date().toISOString();
    const modelo = {
      id: obtenerId(),
      nombre: String(nombre || 'Modelo importado').trim().slice(0, 100) || 'Modelo importado',
      creadoEn: ahora,
      actualizadoEn: ahora,
      origen: 'documento',
      versiones: [{ numero: 1, fecha: ahora, plantillas }]
    };
    modelos.push(modelo);
    if (!guardarModelos(modelos)) throw new Error('No se pudo guardar el modelo importado en este dispositivo.');
    localStorage.setItem(storageKey(KEY_ACTIVO), modelo.id);
    aplicarPlantillas(plantillas);
    renderizarModelosPersonales();
    return modelo;
  }


  const storageKey = key => window.autoperitiaStorageKey
    ? window.autoperitiaStorageKey(key)
    : key;

  function leerJSON(key, fallback) {
    try {
      const valor = JSON.parse(localStorage.getItem(storageKey(key)) || 'null');
      return valor ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  function escribirJSON(key, valor) {
    localStorage.setItem(storageKey(key), JSON.stringify(valor));
  }

  function leerPlantillasActuales() {
    const valor = {
      encabezado: document.getElementById('tplEncabezado')?.value?.trim() || '',
      objetos: document.getElementById('tplObjetos')?.value?.trim() || '',
      remision: document.getElementById('tplRemision')?.value?.trim() || ''
    };
    return valor;
  }

  function validarPlantillas(valor) {
    return Boolean(valor && typeof valor === 'object' &&
      ['encabezado', 'objetos', 'remision'].every(campo =>
        typeof valor[campo] === 'string' && valor[campo].length <= MAX_TEXT_LENGTH));
  }

  function obtenerModelos() {
    const modelos = leerJSON(KEY_MODELOS, []);
    return Array.isArray(modelos) ? modelos.filter(modelo =>
      modelo && typeof modelo.id === 'string' && typeof modelo.nombre === 'string' &&
      Array.isArray(modelo.versiones) && modelo.versiones.length &&
      modelo.versiones.every(version => version && Number.isInteger(version.numero) && validarPlantillas(version.plantillas))
    ) : [];
  }

  function obtenerModeloActivo() {
    const id = localStorage.getItem(storageKey(KEY_ACTIVO)) || '';
    return obtenerModelos().find(modelo => modelo.id === id) || null;
  }

  function guardarModelos(modelos) {
    try {
      escribirJSON(KEY_MODELOS, modelos);
      renderizarModelosPersonales();
      return true;
    } catch (error) {
      alert('No se pudo guardar la biblioteca de modelos. Revisá el espacio disponible del navegador.');
      console.error('Error al guardar modelos personales:', error);
      return false;
    }
  }

  function obtenerId() {
    if (window.crypto?.randomUUID) return 'modelo-' + window.crypto.randomUUID();
    return 'modelo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function aplicarPlantillas(plantillas) {
    if (!validarPlantillas(plantillas)) throw new Error('El modelo no contiene una estructura de textos válida.');
    escribirJSON(KEY_PLANTILLAS, plantillas);
    if (typeof cargarPlantillasGenericas === 'function') cargarPlantillasGenericas();
  }

  function renderizarModelosPersonales() {
    const selector = document.getElementById('selectorModeloPersonal');
    const estado = document.getElementById('estadoModeloPersonal');
    if (!selector) return;
    const modelos = obtenerModelos();
    const activo = obtenerModeloActivo();
    selector.replaceChildren();
    const inicial = document.createElement('option');
    inicial.value = '';
    inicial.textContent = modelos.length ? 'Seleccionar modelo personal…' : 'Todavía no hay modelos personales';
    selector.appendChild(inicial);
    modelos.forEach(modelo => {
      const opcion = document.createElement('option');
      opcion.value = modelo.id;
      opcion.textContent = modelo.nombre + ' · v' + modelo.versiones[modelo.versiones.length - 1].numero;
      selector.appendChild(opcion);
    });
    selector.value = activo?.id || '';
    actualizarSelectorVersionPersonal();
    if (estado) estado.textContent = activo
      ? 'Modelo activo: ' + activo.nombre + ' · versión ' + activo.versiones[activo.versiones.length - 1].numero
      : 'Configuración institucional/personal actual, sin modelo guardado en la biblioteca.';
    const ultimaSync = localStorage.getItem(storageKey(KEY_SYNC));
    const marcaSync = document.getElementById('estadoUltimaSyncModelos');
    if (marcaSync) marcaSync.textContent = ultimaSync
      ? 'Última sincronización: ' + new Date(ultimaSync).toLocaleString('es-AR')
      : 'Todavía no se sincronizó esta biblioteca con la nube.';
    const activar = document.getElementById('activarModeloPersonal');
    const exportar = document.getElementById('exportarModeloPersonal');
    const restaurar = document.getElementById('restaurarVersionModeloPersonal');
    if (activar) activar.disabled = !modelos.length;
    if (exportar) exportar.disabled = !activo;
    if (restaurar) restaurar.disabled = !modelos.length;
  }

  function actualizarSelectorVersionPersonal() {
    const selectorModelo = document.getElementById('selectorModeloPersonal');
    const selectorVersion = document.getElementById('selectorVersionModeloPersonal');
    if (!selectorVersion) return;
    const modelo = obtenerModelos().find(item => item.id === selectorModelo?.value) || obtenerModeloActivo();
    selectorVersion.replaceChildren();
    if (!modelo) {
      const opcion = document.createElement('option');
      opcion.value = '';
      opcion.textContent = 'Sin versiones';
      selectorVersion.appendChild(opcion);
      return;
    }
    modelo.versiones.forEach(version => {
      const opcion = document.createElement('option');
      opcion.value = String(version.numero);
      opcion.textContent = 'Versión ' + version.numero + (version.fecha ? ' · ' + new Date(version.fecha).toLocaleDateString('es-AR') : '');
      selectorVersion.appendChild(opcion);
    });
    selectorVersion.value = String(modelo.versiones[modelo.versiones.length - 1].numero);
  }

  function restaurarVersionModeloPersonal() {
    const id = document.getElementById('selectorModeloPersonal')?.value || '';
    const numero = Number(document.getElementById('selectorVersionModeloPersonal')?.value);
    const modelo = obtenerModelos().find(item => item.id === id);
    const version = modelo?.versiones.find(item => item.numero === numero);
    if (!modelo || !version) {
      alert('Seleccioná un modelo y una versión válida.');
      return;
    }
    if (!confirm('¿Activar la versión ' + numero + ' de «' + modelo.nombre + '»? La versión actual se conservará en el historial.')) return;
    try {
      aplicarPlantillas(version.plantillas);
      localStorage.setItem(storageKey(KEY_ACTIVO), modelo.id);
      renderizarModelosPersonales();
      alert('Se restauró la versión ' + numero + '. Podés guardar los cambios como una nueva versión.');
    } catch (error) {
      alert(error.message);
    }
  }

  function guardarModeloPersonalActual() {
    const nombreCampo = document.getElementById('nombreModeloPersonal');
    const nombre = String(nombreCampo?.value || '').trim();
    const plantillas = leerPlantillasActuales();
    if (!validarPlantillas(plantillas)) {
      alert('Revisá los campos del modelo. Cada texto debe ser válido y no superar los 10.000 caracteres.');
      return;
    }
    const modelos = obtenerModelos();
    const activoId = localStorage.getItem(storageKey(KEY_ACTIVO)) || '';
    const indice = modelos.findIndex(modelo => modelo.id === activoId);
    const ahora = new Date().toISOString();

    if (indice >= 0) {
      const modelo = modelos[indice];
      const anterior = modelo.versiones[modelo.versiones.length - 1];
      if (JSON.stringify(anterior.plantillas) === JSON.stringify(plantillas)) {
        alert('No hay cambios para guardar en este modelo.');
        return;
      }
      modelo.versiones.push({
        numero: anterior.numero + 1,
        fecha: ahora,
        plantillas
      });
      if (modelo.versiones.length > MAX_VERSIONES) modelo.versiones = modelo.versiones.slice(-MAX_VERSIONES);
      modelo.actualizadoEn = ahora;
      if (!guardarModelos(modelos)) return;
      aplicarPlantillas(plantillas);
      alert('Se guardó la versión ' + modelo.versiones[modelo.versiones.length - 1].numero + ' de «' + modelo.nombre + '».');
      return;
    }

    if (!nombre) {
      alert('Escribí un nombre para crear tu primer modelo personal.');
      nombreCampo?.focus();
      return;
    }
    if (modelos.length >= MAX_MODELOS) {
      alert('La biblioteca admite hasta ' + MAX_MODELOS + ' modelos por cuenta en este dispositivo.');
      return;
    }
    const modelo = {
      id: obtenerId(),
      nombre: nombre.slice(0, 100),
      creadoEn: ahora,
      actualizadoEn: ahora,
      versiones: [{ numero: 1, fecha: ahora, plantillas }]
    };
    modelos.push(modelo);
    if (!guardarModelos(modelos)) return;
    localStorage.setItem(storageKey(KEY_ACTIVO), modelo.id);
    aplicarPlantillas(plantillas);
    renderizarModelosPersonales();
    alert('Modelo personal creado y activado. Solo está disponible en esta cuenta y en este dispositivo.');
  }

  function nuevoModeloPersonal() {
    localStorage.removeItem(storageKey(KEY_ACTIVO));
    const nombre = document.getElementById('nombreModeloPersonal');
    if (nombre) nombre.value = '';
    renderizarModelosPersonales();
    nombre?.focus();
  }

  function activarModeloPersonal() {
    const id = document.getElementById('selectorModeloPersonal')?.value || '';
    const modelo = obtenerModelos().find(item => item.id === id);
    if (!modelo) {
      alert('Seleccioná un modelo personal válido.');
      return;
    }
    const version = modelo.versiones[modelo.versiones.length - 1];
    try {
      aplicarPlantillas(version.plantillas);
      localStorage.setItem(storageKey(KEY_ACTIVO), modelo.id);
      renderizarModelosPersonales();
      alert('Se activó «' + modelo.nombre + '», versión ' + version.numero + '.');
    } catch (error) {
      alert(error.message);
    }
  }

  function exportarModeloPersonal() {
    const modelo = obtenerModeloActivo();
    if (!modelo) {
      alert('No hay un modelo personal activo para exportar.');
      return;
    }
    const paquete = {
      tipo: 'AutoPeritIA.ModeloPericialPersonal',
      versionEsquema: 1,
      nombre: modelo.nombre,
      exportadoEn: new Date().toISOString(),
      versiones: modelo.versiones
    };
    const blob = new Blob([JSON.stringify(paquete, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'AutoPeritIA_Modelo_' + modelo.nombre.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) + '.json';
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importarModeloPersonal(evento) {
    const archivo = evento?.target?.files?.[0];
    if (!archivo) return;
    evento.target.value = '';
    if (archivo.size > 1024 * 1024) {
      alert('El archivo de modelo supera el límite de 1 MB.');
      return;
    }
    try {
      const paquete = JSON.parse(await archivo.text());
      if (paquete?.tipo !== 'AutoPeritIA.ModeloPericialPersonal' ||
          paquete.versionEsquema !== 1 || !Array.isArray(paquete.versiones) ||
          !paquete.versiones.length || paquete.versiones.length > MAX_VERSIONES ||
          !paquete.versiones.every(version => Number.isInteger(version.numero) && validarPlantillas(version.plantillas))) {
        throw new Error('El archivo no tiene el formato de modelo personal de AutoPeritIA.');
      }
      const modelos = obtenerModelos();
      if (modelos.length >= MAX_MODELOS) throw new Error('La biblioteca admite hasta ' + MAX_MODELOS + ' modelos por cuenta.');
      const ahora = new Date().toISOString();
      const modelo = {
        id: obtenerId(),
        nombre: String(paquete.nombre || archivo.name.replace(/\.json$/i, '')).slice(0, 100),
        creadoEn: ahora,
        actualizadoEn: ahora,
        versiones: paquete.versiones.map((version, indice) => ({
          numero: indice + 1,
          fecha: typeof version.fecha === 'string' ? version.fecha : ahora,
          plantillas: version.plantillas
        }))
      };
      modelos.push(modelo);
      if (!guardarModelos(modelos)) return;
      localStorage.setItem(storageKey(KEY_ACTIVO), modelo.id);
      aplicarPlantillas(modelo.versiones[modelo.versiones.length - 1].plantillas);
      renderizarModelosPersonales();
      alert('Modelo importado y activado en esta cuenta.');
    } catch (error) {
      alert('No se pudo importar el modelo: ' + (error?.message || 'archivo inválido'));
    }
  }

  function inicializar() {
    document.getElementById('activarModeloPersonal')?.addEventListener('click', activarModeloPersonal);
    document.getElementById('restaurarVersionModeloPersonal')?.addEventListener('click', restaurarVersionModeloPersonal);
    document.getElementById('selectorModeloPersonal')?.addEventListener('change', actualizarSelectorVersionPersonal);
    document.getElementById('guardarModeloPersonal')?.addEventListener('click', guardarModeloPersonalActual);
    document.getElementById('nuevoModeloPersonal')?.addEventListener('click', nuevoModeloPersonal);
    document.getElementById('exportarModeloPersonal')?.addEventListener('click', exportarModeloPersonal);
    document.getElementById('sincronizarModelosPersonales')?.addEventListener('click', sincronizarModelosPersonales);
    document.getElementById('importarModeloPersonal')?.addEventListener('change', importarModeloPersonal);
    renderizarModelosPersonales();
  }

  window.AutoPeritIAModelos = Object.freeze({
    renderizar: renderizarModelosPersonales,
    guardar: guardarModeloPersonalActual,
    nuevo: nuevoModeloPersonal,
    activar: activarModeloPersonal,
    restaurarVersion: restaurarVersionModeloPersonal,
    exportar: exportarModeloPersonal,
    importar: importarModeloPersonal,
    importarDesdeDocumento,
    sincronizar: sincronizarModelosPersonales
  });
  inicializar();
})();
