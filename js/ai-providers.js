/* Adaptadores multimodelo de AutoPeritIA. Las claves se mantienen sólo en memoria durante la sesión; el proxy seguro debe configurarse antes de uso institucional. */
(() => {
  const PROVIDERS = {
    google: {
      label: 'Google Gemini',
      models: [
        { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash · recomendado / estable' },
        { value: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview · razonamiento (vista previa)' },
        { value: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview · alternativo (vista previa)' }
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
    },
    anthropic: {
      label: 'Anthropic · Claude',
      models: [
        { value: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 · equilibrado' },
        { value: 'claude-opus-5-5', label: 'Claude Opus 5.5 · avanzado' },
        { value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 · rápido' }
      ],
      placeholder: 'API Key de Anthropic'
    }
  };
  const SESSION_KEYS = Object.create(null);
  const STORAGE_PROVIDER = 'autoperitia_ai_provider';
  const STORAGE_MODELS = 'autoperitia_ai_models';

  function providerId() {
    const select = document.getElementById('aiProviderSelect');
    const value = select?.value || localStorage.getItem(STORAGE_PROVIDER) || 'google';
    return Object.prototype.hasOwnProperty.call(PROVIDERS, value) ? value : 'google';
  }
  function modelMap() {
    try { return JSON.parse(localStorage.getItem(STORAGE_MODELS) || '{}'); }
    catch (_) { return {}; }
  }
  function getConfig() {
    const provider = providerId();
    const spec = PROVIDERS[provider];
    const model = document.getElementById('modeloSelect')?.value || modelMap()[provider] || spec.models[0].value;
    const inputKey = document.getElementById('apiKeyInput')?.value?.trim();
    return { provider, providerLabel: spec.label, model, apiKey: inputKey || SESSION_KEYS[provider] || '' };
  }
  function initialize() {
    const providerSelect = document.getElementById('aiProviderSelect');
    const modelSelect = document.getElementById('modeloSelect');
    const keyInput = document.getElementById('apiKeyInput');
    if (!providerSelect || !modelSelect || !keyInput) return;
    const provider = localStorage.getItem(STORAGE_PROVIDER) || 'google';
    providerSelect.value = Object.prototype.hasOwnProperty.call(PROVIDERS, provider) ? provider : 'google';
    updateModels();
    const config = getConfig();
    keyInput.value = SESSION_KEYS[config.provider] || '';
    keyInput.placeholder = PROVIDERS[config.provider].placeholder;
    const status = document.getElementById('apiStatus');
    if (status) status.textContent = 'Las claves no se guardan; ingresalas para esta sesión.';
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
      keyInput.placeholder = spec.placeholder;
      keyInput.value = SESSION_KEYS[provider] || '';
    }
    const status = document.getElementById('apiStatus');
    if (status) status.textContent = 'Clave requerida para esta sesión; no se almacena.';
  }
  function saveConfig() {
    const config = getConfig();
    if (!config.apiKey) throw new Error('Ingresá la clave API del proveedor seleccionado.');
    SESSION_KEYS[config.provider] = config.apiKey;
    localStorage.setItem(STORAGE_PROVIDER, config.provider);
    const models = modelMap();
    models[config.provider] = config.model;
    localStorage.setItem(STORAGE_MODELS, JSON.stringify(models));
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

      const reintentable = response.status === 429 || (esLectura && [502, 503, 504].includes(response.status));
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
  async function listarModelosGoogle(apiKey, signal) {
    if (!apiKey) throw new Error('Falta la clave API de Google para consultar los modelos disponibles.');
    const response = await fetchResiliente('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      signal
    });
    const data = await readJson(response);
    return (Array.isArray(data.models) ? data.models : []).map(item => ({
      name: String(item.name || '').replace(/^models\//, ''),
      displayName: item.displayName || item.name || '',
      supportedGenerationMethods: Array.isArray(item.supportedGenerationMethods)
        ? item.supportedGenerationMethods
        : []
    }));
  }
  async function generate({ provider, model, apiKey, systemPrompt, userPrompt, signal }) {
    if (!PROVIDERS[provider]) throw new Error('Proveedor de IA no reconocido.');
    if (!apiKey) throw new Error('Falta la clave API del proveedor seleccionado.');
    if (typeof systemPrompt !== 'string' || typeof userPrompt !== 'string') {
      throw new Error('La solicitud de redacción debe contener únicamente instrucciones y datos textuales.');
    }
    if (signal?.aborted) {
      const error = new Error('La solicitud fue cancelada.');
      error.name = 'AbortError';
      throw error;
    }
    let response, data, text;
    if (provider === 'google') {
      response = await fetchResiliente(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { maxOutputTokens: 16000, temperature: 0.25 }
        })
      });
      data = await readJson(response);
      const candidatoGoogle = data.candidates?.[0];
      if (candidatoGoogle?.finishReason === 'MAX_TOKENS') {
        throw new Error('Gemini alcanzó el límite de extensión de respuesta. El informe anterior se conserva; reducí el volumen de datos o volvé a intentar con un modelo de mayor capacidad de salida.');
      }
      if (candidatoGoogle?.finishReason && !['STOP', 'FINISH_REASON_UNSPECIFIED'].includes(candidatoGoogle.finishReason)) {
        throw new Error(`Gemini no completó la redacción (motivo: ${candidatoGoogle.finishReason}). Revisá el pedido y la configuración del modelo.`);
      }
      text = (data.candidates || []).flatMap(item => item.content?.parts || []).filter(part => typeof part.text === 'string').map(part => part.text).join('\n').trim();
    } else if (provider === 'openai') {
      response = await fetchResiliente('https://api.openai.com/v1/responses', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, signal,
        body: JSON.stringify({ model, instructions: systemPrompt, input: userPrompt, max_output_tokens: 16000 })
      });
      data = await readJson(response);
      if (data.status === 'incomplete' || data.incomplete_details?.reason === 'max_output_tokens') {
        throw new Error('OpenAI alcanzó el límite de extensión de respuesta. El informe anterior se conserva; dividí el relevamiento o elegí un modelo con mayor capacidad de salida.');
      }
      if (data.status === 'failed') {
        throw new Error(data.error?.message || 'OpenAI no pudo completar la solicitud. No se reemplazó el informe anterior.');
      }
      text = data.output_text;
      if (!text && Array.isArray(data.output)) {
        text = data.output.flatMap(item => item.content || [])
          .filter(part => part.type === 'output_text' || typeof part.text === 'string')
          .map(part => part.text || '').join('\n');
      }
      text = String(text || '').trim();
    } else {
      response = await fetchResiliente('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        signal,
        body: JSON.stringify({ model, max_tokens: 16000, temperature: 0.2, system: systemPrompt, messages: [{ role: 'user', content: userPrompt }] })
      });
      data = await readJson(response);
      if (data.stop_reason === 'max_tokens') {
        throw new Error('Claude alcanzó el límite de extensión de respuesta. El informe anterior se conserva; dividí el relevamiento o elegí un modelo con mayor capacidad de salida.');
      }
      if (data.stop_reason && !['end_turn', 'stop_sequence'].includes(data.stop_reason)) {
        throw new Error(`Claude no completó la redacción (motivo: ${data.stop_reason}). No se reemplazó el informe anterior.`);
      }
      text = (data.content || []).filter(part => part.type === 'text').map(part => part.text).join('\n').trim();
    }
    if (!text) throw new Error('El proveedor respondió, pero no devolvió texto utilizable.');
    return text;
  }
  window.AutoPeritIAAI = { providers: PROVIDERS, getConfig, initialize, updateModels, saveConfig, generate, listarModelosGoogle, clearSessionKeys: () => { Object.keys(SESSION_KEYS).forEach(key => delete SESSION_KEYS[key]); } };
})();
