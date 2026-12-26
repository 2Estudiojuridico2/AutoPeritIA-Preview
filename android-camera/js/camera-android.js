/* Puente Android aislado. La lectura de cada original es bajo demanda y secuencial. */
(function instalarPuenteCamaraAndroid(global) {
  'use strict';

  function pluginDisponible() {
    return Boolean(global.Capacitor?.isNativePlatform?.() &&
      global.Capacitor?.Plugins?.CameraSession);
  }

  async function obtenerArchivo(item) {
    if (!pluginDisponible() || !item?.path) throw new Error('La fotografía temporal no está disponible.');
    const webPath = global.Capacitor.convertFileSrc(item.path);
    const response = await fetch(webPath, { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo leer una fotografía temporal de Android.');
    const blob = await response.blob();
    const nombre = String(item.name || ('captura-' + Date.now() + '.jpg'));
    return new File([blob], nombre, { type: blob.type || 'image/jpeg', lastModified: Date.now() });
  }

  async function capturarSesion() {
    if (!pluginDisponible()) throw new Error('La cámara continua solo está disponible en la aplicación Android instalada.');
    const result = await global.Capacitor.Plugins.CameraSession.captureSession();
    if (result?.cancelled || !Array.isArray(result?.files) || !result.files.length) {
      return { cancelled: true, files: [] };
    }
    return { cancelled: false, files: result.files };
  }

  async function confirmarPersistencia(names) {
    if (!pluginDisponible() || !Array.isArray(names) || !names.length) return { removed: 0 };
    return await global.Capacitor.Plugins.CameraSession.acknowledgeFiles({ names });
  }

  async function recuperarPendientes() {
    if (!pluginDisponible()) return [];
    const result = await global.Capacitor.Plugins.CameraSession.listPendingFiles();
    return Array.isArray(result?.files) ? result.files : [];
  }

  global.AutoPeritIACameraAndroid = {
    disponible: pluginDisponible,
    capturarSesion,
    obtenerArchivo,
    confirmarPersistencia,
    recuperarPendientes
  };
})(window);
