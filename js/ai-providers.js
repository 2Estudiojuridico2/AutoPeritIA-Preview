/* Adaptadores multimodelo de AutoPeritIA. Las claves se mantienen sólo en memoria durante la sesión; el proxy seguro debe configurarse antes de uso institucional. */
(() => {
  const PROVIDERS = {
    google: {
      label: 'Google Gemini',
      models: [
        { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite · predeterminado (gratuito)' },
        { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash · alternativo (gratuito)' }
      ],
      placeholder: 'API Key de Google AI Studio'
    },
    openai: {
      label: 'OpenAI · ChatGPT',
      models: [
        { value: 'gpt-6.3-astra', label: 'GPT-6.3 Astra · avanzado' },
        { value: 'gpt-6.2-sol', label: 'GPT-6.2 Sol · equilibrado' },
        { value: 'gpt-6.1-terra', label: 'GPT-6.1 Terra · rápido' }
      ],
      placeholder: 'API Key de OpenAI'
    }
  };
  const SESSION_KEYS = Object.create(null);
  const STORAGE_PROVIDER = 'autoperitia_ai_provider';
  const STORAGE_MODELS = 'autoperitia_ai_models';
  const scopedStorageKey = key => typeof window.autoperitiaStorageKey === 'function'
    ? window.autoperitiaStorageKey(key)
    : key;

  function providerId() {
    const select = document.getElementById('aiProviderSelect');
    const value = select?.value || localStorage.getItem(scopedStorageKey(STORAGE_PROVIDER)) || 'google';
    return Object.prototype.hasOwnProperty.call(PROVIDERS, value) ? value : 'google';
  }
  function modelMap() {
    try { return JSON.parse(localStorage.getItem(scopedStorageKey(STORAGE_MODELS)) || '{}'); }
    catch (_) { return {}; }
  }
  function getConfig() {
    const provider = providerId();
    const spec = PROVIDERS[provider];
    const model = document.getElementById('modeloSelect')?.value || modelMap()[provider] || spec.models[0].value;
    return { provider, providerLabel: spec.label, model, apiKey: '' };
  }
  function initialize() {
    const providerSelect = document.getElementById('aiProviderSelect');
    const modelSelect = document.getElementById('modeloSelect');
    const keyInput = document.getElementById('apiKeyInput');
    if (!providerSelect || !modelSelect || !keyInput) return;
    const provider = localStorage.getItem(scopedStorageKey(STORAGE_PROVIDER)) || 'google';
    providerSelect.value = Object.prototype.hasOwnProperty.call(PROVIDERS, provider) ? provider : 'google';
    updateModels();
    const config = getConfig();
    keyInput.value = '';
    keyInput.disabled = true;
    keyInput.placeholder = 'La clave del proveedor se administra de forma segura en el servidor.';
    const status = document.getElementById('apiStatus');
    if (status) status.textContent = 'IA protegida por servidor: no ingreses ni compartas claves API en este dispositivo.';
  }
  function updateModels() {
    const provider = providerId();
    const select = document.getElementById('modeloSelect');
    if (!select) return;
    const spec = PROVIDERS[provider];
    const previous = modelMap()[provider];
    select.replaceChildren(...spec.models.map(item => {
      const option = document.createElement('option');
      option.value = item.value;
      option.textContent = item.label;
      return option;
    }));
    select.value = spec.models.some(item => item.value === previous) ? previous : spec.models[0].value;
    const keyInput = document.getElementById('apiKeyInput');
    if (keyInput) {
      keyInput.placeholder = 'La clave del proveedor se administra de forma segura en el servidor.';
      keyInput.value = '';
      keyInput.disabled = true;
    }
    const status = document.getElementById('apiStatus');
    if (status) status.textContent = 'Proveedor y modelo seleccionados. La credencial permanece en el servidor.';
  }
  function saveConfig() {
    const config = getConfig();
    localStorage.setItem(scopedStorageKey(STORAGE_PROVIDER), config.provider);
    const models = modelMap();
    models[config.provider] = config.model;
    localStorage.setItem(scopedStorageKey(STORAGE_MODELS), JSON.stringify(models));
    return config;
  }
  function esperarReintento(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        const error = new Error('La solicitud fue cancelada.');
        error.name = 'AbortError';
        reject(error);
        return;
      }
      let temporizador;
      const limpiar = () => {
        if (temporizador) clearTimeout(temporizador);
        signal?.removeEventListener('abort', cancelar);
      };
      const cancelar = () => {
        limpiar();
        const error = new Error('La solicitud fue cancelada.');
        error.name = 'AbortError';
        reject(error);
      };
      signal?.addEventListener('abort', cancelar, { once: true });
      temporizador = setTimeout(() => {
        limpiar();
        resolve();
      }, ms);
    });
  }

  function obtenerRetryAfter(response) {
    const valor = response?.headers?.get?.('Retry-After');
    if (!valor) return 0;
    const segundos = Number(valor);
    if (Number.isFinite(segundos) && segundos >= 0) return segundos * 1000;
    const fecha = Date.parse(valor);
    return Number.isFinite(fecha) ? Math.max(0, fecha - Date.now()) : 0;
  }

  async function fetchResiliente(url, opciones = {}) {
    const maxIntentos = 3;
    const signal = opciones.signal;
    const metodo = String(opciones.method || 'GET').toUpperCase();
    const esLectura = metodo === 'GET' || metodo === 'HEAD';
    for (let intento = 0; intento < maxIntentos; intento++) {
      if (signal?.aborted) {
        const error = new Error('La solicitud fue cancelada.');
        error.name = 'AbortError';
        throw error;
      }
      let response;
      try {
        response = await fetch(url, opciones);
      } catch (error) {
        if (error?.name === 'AbortError' || signal?.aborted) throw error;
        if (!esLectura || !(error instanceof TypeError) || intento === maxIntentos - 1) throw error;
        await esperarReintento(700 * (2 ** intento) + Math.floor(Math.random() * 500), signal);
        continue;
      }

      // GenerateContent puede responder 503 de forma transitoria. Reintentar solo
      // esa operación de Google, sin repetir errores de red ambiguos en POST.
      const generacionGoogle = metodo === 'POST' && String(url).startsWith('https://generativelanguage.googleapis.com/v1beta/models/') && String(url).endsWith(':generateContent');
      const reintentable = response.status === 429 || (esLectura && [502, 503, 504].includes(response.status)) || (generacionGoogle && response.status === 503);
      if (!reintentable || intento === maxIntentos - 1) {
        return response;
      }
      const retryAfter = obtenerRetryAfter(response);
      const espera = retryAfter > 0
        ? retryAfter + Math.floor(Math.random() * 250)
        : 700 * (2 ** intento) + Math.floor(Math.random() * 500);
      await esperarReintento(espera, signal);
    }
    throw new Error('No se pudo completar la solicitud al proveedor de IA.');
  }

  async function readJson(response) {
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; }
    catch (_) { data = { raw: raw.slice(0, 1000) }; }
    if (!response.ok) {
      // Google puede devolver 404 sin cuerpo durante fallas transitorias de
      // generateContent. No confundir esa respuesta con una clave inválida
      // ni afirmar que el identificador del modelo sea incorrecto.
      if (response.status === 404 && (!raw.trim() || /^not found$/i.test(raw.trim()))) {
        throw new Error('Google respondió HTTP 404 sin contenido de error en GenerateContent. Esta respuesta no permite concluir que la API Key o el modelo sean inválidos; puede tratarse de una incidencia transitoria del servicio. Esperá unos minutos y volvé a probar. Si persiste, verificá el estado de Gemini API y conservá este diagnóstico.');
      }
      const detail = data.error?.message || data.message || data.raw || response.statusText || 'Sin detalle del proveedor.';
      const diagnostico = response.status === 401 || response.status === 403
        ? ' Verificá la clave API, sus permisos y el acceso del proyecto al modelo.'
        : response.status === 404
          ? ' Verificá que el identificador del modelo exista y esté disponible para esta cuenta.'
          : response.status === 413
            ? ' El contenido de la solicitud supera el tamaño admitido.'
            : response.status === 429
              ? ' Se alcanzó un límite de uso o cuota. Revisá los límites del proyecto y esperá el intervalo indicado por el proveedor.'
              : response.status >= 500
                ? ' El proveedor presenta un error temporal. Conservá los datos locales y reintentá más tarde.'
                : '';
      throw new Error(`Error de ${response.status} (${response.statusText || 'API'}): ${detail}${diagnostico}`);
    }
    return data;
  }
  async function generate({ provider, model, systemPrompt, userPrompt, signal }) {
    if (!PROVIDERS[provider]) throw new Error('Proveedor de IA no reconocido.');
    if (typeof systemPrompt !== 'string' || typeof userPrompt !== 'string') {
      throw new Error('La solicitud debe contener instrucciones y datos textuales.');
    }
    if (signal?.aborted) {
      const error = new Error('La solicitud fue cancelada.');
      error.name = 'AbortError';
      throw error;
    }
    const proxy = window.AutoPeritIAAIProxy;
    if (typeof proxy?.generate !== 'function') {
      throw new Error('El servicio seguro de IA todavía no está disponible. Verificá la conexión y la sesión de usuario.');
    }
    try {
      const pending = proxy.generate({ provider, model, systemPrompt, userPrompt, signal });
      if (signal) {
        const aborted = new Promise((_, reject) => {
          if (signal.aborted) {
            const error = new Error('La solicitud fue cancelada.');
            error.name = 'AbortError';
            reject(error);
          } else {
            signal.addEventListener('abort', () => {
              const error = new Error('La solicitud fue cancelada.');
              error.name = 'AbortError';
              reject(error);
            }, { once: true });
          }
        });
        return String(await Promise.race([pending, aborted]) || '').trim();
      }
      return String(await pending || '').trim();
    } catch (error) {
      const code = String(error?.code || '');
      const mensaje = error?.message || 'No se pudo completar la solicitud de IA.';
      if (code.includes('resource-exhausted')) throw new Error('Límite de uso alcanzado: ' + mensaje);
      if (code.includes('unavailable')) throw new Error('Servicio temporalmente no disponible: ' + mensaje);
      if (code.includes('unauthenticated') || code.includes('permission-denied')) throw new Error('Acceso no autorizado al servicio de IA: ' + mensaje);
      throw new Error(mensaje);
    }
  }
  window.AutoPeritIAAI = { providers: PROVIDERS, getConfig, initialize, updateModels, saveConfig, generate, clearSessionKeys: () => { Object.keys(SESSION_KEYS).forEach(key => delete SESSION_KEYS[key]); } };
})();
