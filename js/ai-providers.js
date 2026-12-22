/* Adaptadores multimodelo de AutoPeritIA. Todas las solicitudes se procesan mediante el proxy autenticado del servidor. */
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
  const STORAGE_PROVIDER = 'autoperitia_ai_provider';
  const STORAGE_MODELS = 'autoperitia_ai_models';
  const STORAGE_MODEL_PREFS_VERSION = 'autoperitia_ai_model_prefs_version';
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
    return { provider, providerLabel: spec.label, model };
  }
  function initialize() {
    const providerSelect = document.getElementById('aiProviderSelect');
    const modelSelect = document.getElementById('modeloSelect');
    const keyInput = document.getElementById('apiKeyInput');
    if (!providerSelect || !modelSelect || !keyInput) return;
    const provider = localStorage.getItem(scopedStorageKey(STORAGE_PROVIDER)) || 'google';
    providerSelect.value = Object.prototype.hasOwnProperty.call(PROVIDERS, provider) ? provider : 'google';
    const modelPrefsVersionKey = scopedStorageKey(STORAGE_MODEL_PREFS_VERSION);
    if (localStorage.getItem(modelPrefsVersionKey) !== '20261222-v1') {
      const models = modelMap();
      if (!models.google || models.google === 'gemini-3.8-flash') {
        models.google = 'gemini-3.5-flash-lite';
        localStorage.setItem(scopedStorageKey(STORAGE_MODELS), JSON.stringify(models));
      }
      localStorage.setItem(modelPrefsVersionKey, '20261222-v1');
    }
    updateModels();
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
  window.AutoPeritIAAI = { providers: PROVIDERS, getConfig, initialize, updateModels, saveConfig, generate };
})();
