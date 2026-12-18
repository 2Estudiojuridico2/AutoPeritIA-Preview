/**
 * AutoPeritIA — preparación de almacenamiento multiusuario.
 *
 * No reemplaza js/db.js ni se carga desde index.html. Permite inspeccionar la
 * base histórica y preparar una base vacía por UID sin copiar, mover ni borrar
 * expedientes. La integración requiere autenticación y aprobación verificadas.
 */
const DB_VERSION = 3;
const LEGACY_DB_NAME = 'PericiasVialesCABA_DB';
const TENANT_DB_PREFIX = 'AutoPeritIA_Usuario_';
const STORES = Object.freeze({
  informes: { keyPath: 'id', indexes: [] },
  eliminaciones: { keyPath: 'identidadRegistro', indexes: [] },
  adjuntos: {
    keyPath: 'clave',
    indexes: [
      { name: 'periciaId', keyPath: 'periciaId', options: { unique: false } },
      { name: 'rol', keyPath: 'rol', options: { unique: false } }
    ]
  }
});

function validarUID(uid) {
  const valor = String(uid ?? '').trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(valor)) {
    throw new TypeError('UID de Firebase ausente o con formato no válido.');
  }
  return valor;
}

function nombreBaseUsuario(uid) {
  return TENANT_DB_PREFIX + validarUID(uid);
}

function crearEsquema(db, transaction) {
  for (const [nombre, definicion] of Object.entries(STORES)) {
    const store = db.objectStoreNames.contains(nombre)
      ? transaction.objectStore(nombre)
      : db.createObjectStore(nombre, { keyPath: definicion.keyPath });
    for (const indice of definicion.indexes) {
      if (!store.indexNames.contains(indice.name)) {
        store.createIndex(indice.name, indice.keyPath, indice.options);
      }
    }
  }
}

function abrirBase(nombre, { crear = false } = {}) {
  return new Promise((resolve, reject) => {
    let solicitud;
    try {
      solicitud = crear ? indexedDB.open(nombre, DB_VERSION) : indexedDB.open(nombre);
    } catch (error) {
      reject(error);
      return;
    }
    solicitud.onupgradeneeded = event => {
      if (!crear && event.oldVersion === 0) {
        try { event.target.transaction.abort(); } catch (_) {}
        reject(new Error('La base histórica no existe; se evitó crearla accidentalmente.'));
        return;
      }
      if (crear) crearEsquema(event.target.result, event.target.transaction);
    };
    solicitud.onerror = () => reject(solicitud.error || new Error('No se pudo abrir IndexedDB.'));
    solicitud.onblocked = () => reject(new Error('La base está bloqueada por otra pestaña. Cerrá las demás ventanas de AutoPeritIA.'));
    solicitud.onsuccess = () => {
      const db = solicitud.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

function verificarEsquema(db) {
  const faltantes = Object.keys(STORES).filter(nombre => !db.objectStoreNames.contains(nombre));
  if (faltantes.length) {
    throw new Error('Faltan almacenes requeridos: ' + faltantes.join(', '));
  }
  const tx = db.transaction(Object.keys(STORES), 'readonly');
  for (const [nombre, definicion] of Object.entries(STORES)) {
    const store = tx.objectStore(nombre);
    if (store.keyPath !== definicion.keyPath) {
      throw new Error('El almacén ' + nombre + ' tiene una clave incompatible.');
    }
    for (const indice of definicion.indexes) {
      if (!store.indexNames.contains(indice.name) ||
          store.index(indice.name).keyPath !== indice.keyPath) {
        throw new Error('Falta el índice compatible ' + nombre + '.' + indice.name + '.');
      }
    }
  }
}

function contarStores(db) {
  const nombres = Array.from(db.objectStoreNames);
  if (!nombres.length) return Promise.resolve({});
  return new Promise((resolve, reject) => {
    const resultado = {};
    let tx;
    try {
      tx = db.transaction(nombres, 'readonly');
      for (const nombre of nombres) {
        const req = tx.objectStore(nombre).count();
        req.onsuccess = () => { resultado[nombre] = req.result; };
        req.onerror = () => {
          try { tx.abort(); } catch (_) {}
          reject(req.error || new Error('No se pudo contar el almacén ' + nombre + '.'));
        };
      }
      tx.oncomplete = () => resolve(resultado);
      tx.onerror = () => reject(tx.error || new Error('Falló la inspección de IndexedDB.'));
      tx.onabort = () => reject(tx.error || new Error('Se canceló la inspección de IndexedDB.'));
    } catch (error) {
      reject(error);
    }
  });
}

async function generarInforme(db) {
  verificarEsquema(db);
  const counts = await contarStores(db);
  return {
    nombre: db.name,
    version: db.version,
    stores: Array.from(db.objectStoreNames),
    counts,
    total: Object.values(counts).reduce((suma, n) => suma + Number(n || 0), 0),
    modificada: false
  };
}

export async function inspeccionarBaseHistorica() {
  const db = await abrirBase(LEGACY_DB_NAME);
  try {
    return await generarInforme(db);
  } finally {
    db.close();
  }
}

export async function abrirBaseAislada(uid) {
  const db = await abrirBase(nombreBaseUsuario(uid), { crear: true });
  try {
    verificarEsquema(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export async function inspeccionarBaseAislada(uid) {
  const db = await abrirBaseAislada(uid);
  try {
    return await generarInforme(db);
  } finally {
    db.close();
  }
}

export const almacenamientoMultiusuario = Object.freeze({
  versionEsquema: DB_VERSION,
  stores: Object.freeze(Object.keys(STORES)),
  nombreBaseUsuario
});
