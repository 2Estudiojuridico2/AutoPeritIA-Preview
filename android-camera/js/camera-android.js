/* Puente Android aislado. El navegador/PWA continúa usando su selector nativo. */
(function instalarPuenteCamaraAndroid(global) {
  'use strict';

  function pluginDisponible() {
    return Boolean(global.Capacitor?.isNativePlatform?.() &&
      global.Capacitor?.Plugins?.CameraSession);
  }

  async function obtenerBlobDeArchivo(path) {
    const webPath = global.Capacitor.convertFileSrc(path);
    const response = await fetch(webPath, { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo leer una fotografía temporal de Android.');
    return await response.blob();
  }

  async function capturarSesion() {
    if (!pluginDisponible()) throw new Error('La cámara continua solo está disponible en la aplicación Android instalada.');
    const plugin = global.Capacitor.Plugins.CameraSession;
    const result = await plugin.captureSession();
    if (result?.cancelled || !Array.isArray(result?.files) || !result.files.length) return { cancelled: true, files: [] };

    const archivos = [];
    for (const item of result.files) {
      const blob = await obtenerBlobDeArchivo(item.path);
      const nombre = String(item.name || ('captura-' + Date.now() + '.jpg'));
      archivos.push({ name: nombre, blob: new File([blob], nombre, { type: blob.type || 'image/jpeg', lastModified: Date.now() }) });
    }
    return { cancelled: false, files: archivos, names: result.files.map(item => item.name) };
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
    confirmarPersistencia,
    recuperarPendientes
  };
})(window);
