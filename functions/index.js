import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineString, defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp();

const db = getFirestore();
const webApiKey = defineString('FIREBASE_WEB_API_KEY');
const MENSAJE_ACCESO = 'No se pudo validar el acceso o la cuenta no está habilitada.';

async function consultarIdentityToolkit(endpoint, body, apiKey) {
  const response = await fetch(
    'https://identitytoolkit.googleapis.com/v1/' + endpoint + '?key=' + encodeURIComponent(apiKey),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }
  );
  let data = {};
  try { data = await response.json(); } catch (_) {}
  return { ok: response.ok, data };
}

/**
 * Resuelve un nombre de usuario privado y autentica la contraseña contra
 * Firebase Authentication. Nunca devuelve el correo al navegador.
 *
 * La función requiere App Check y solo emite un custom token cuando:
 * - la reserva username pertenece al UID del perfil;
 * - el correo autenticado coincide con el perfil;
 * - Firebase Authentication confirma la contraseña y el correo verificado;
 * - el perfil está aprobado.
 */
export const loginWithUsername = onCall(
  { enforceAppCheck: true, maxInstances: 10, timeoutSeconds: 15 },
  async request => {
    const username = typeof request.data?.username === 'string'
      ? request.data.username.trim().toLowerCase()
      : '';
    const password = typeof request.data?.password === 'string'
      ? request.data.password
      : '';

    if (!/^[a-z0-9._-]{3,24}$/.test(username) || password.length < 8 || password.length > 256) {
      throw new HttpsError('unauthenticated', MENSAJE_ACCESO);
    }

    try {
      const reservation = await db.doc('usernames/' + username).get();
      if (!reservation.exists) throw new Error('invalid-account');
      const uid = reservation.get('uid');
      if (typeof uid !== 'string' || !uid) throw new Error('invalid-account');

      const profileSnapshot = await db.doc('users/' + uid).get();
      if (!profileSnapshot.exists) throw new Error('invalid-account');
      const profile = profileSnapshot.data();
      const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
      if (!email || profile.uid !== uid || profile.username !== username) {
        throw new Error('invalid-account');
      }

      const apiKey = webApiKey.value();
      if (!apiKey) throw new Error('identity-service-not-configured');

      const signIn = await consultarIdentityToolkit('accounts:signInWithPassword', {
        email,
        password,
        returnSecureToken: true
      }, apiKey);
      if (!signIn.ok || signIn.data.localId !== uid || !signIn.data.idToken) {
        throw new Error('invalid-account');
      }

      const account = await consultarIdentityToolkit('accounts:lookup', {
        idToken: signIn.data.idToken
      }, apiKey);
      const authenticatedUser = account.data.users?.[0];
      if (!account.ok ||
          authenticatedUser?.localId !== uid ||
          authenticatedUser?.emailVerified !== true ||
          String(authenticatedUser?.email || '').trim().toLowerCase() !== email ||
          profile.status !== 'approved') {
        throw new Error('invalid-account');
      }

      const customToken = await getAuth().createCustomToken(uid);
      return { customToken };
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      // No distinguir usuario inexistente, contraseña incorrecta, correo no
      // verificado o cuenta pendiente/suspendida: evita enumeración de cuentas.
      console.warn('Intento de acceso por nombre de usuario rechazado.');
      throw new HttpsError('unauthenticated', MENSAJE_ACCESO);
    }
  }
);

const geminiApiKey = defineSecret('GEMINI_API_KEY');
const openaiApiKey = defineSecret('OPENAI_API_KEY');

const MODELOS_GEMINI_PERMITIDOS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash'
]);
const MODELOS_OPENAI_PERMITIDOS = new Set([
  'gpt-6.3-astra',
  'gpt-6.2-sol',
  'gpt-6.1-terra'
]);

function validarTexto(valor, nombre, maximo) {
  if (typeof valor !== 'string' || valor.length > maximo) {
    throw new HttpsError('invalid-argument', 'La solicitud contiene un campo de texto inválido o demasiado extenso: ' + nombre + '.');
  }
  return valor;
}

async function controlarConsumo(uid) {
  const ref = db.doc('aiUsage/' + uid);
  const ahora = Date.now();
  const dia = new Date(ahora).toISOString().slice(0, 10);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const actual = snap.exists ? snap.data() : {};
    const minutoInicio = Number(actual.minuteWindow || 0);
    const minutoCount = ahora - minutoInicio < 60000 ? Number(actual.minuteCount || 0) : 0;
    const diaCount = actual.day === dia ? Number(actual.dayCount || 0) : 0;
    if (minutoCount >= 12) {
      throw new HttpsError('resource-exhausted', 'Se alcanzó el límite temporal de solicitudes de IA. Esperá un minuto y volvé a intentar.');
    }
    if (diaCount >= 150) {
      throw new HttpsError('resource-exhausted', 'Se alcanzó el límite diario de solicitudes de IA para esta cuenta.');
    }
    tx.set(ref, {
      minuteWindow: minutoCount ? minutoInicio : ahora,
      minuteCount: minutoCount + 1,
      day: dia,
      dayCount: diaCount + 1,
      updatedAt: new Date(ahora)
    }, { merge: true });
  });
}

async function fetchProveedorConReintentos(url, options) {
  let ultimaRespuesta;
  for (let intento = 0; intento < 3; intento++) {
    const response = await fetch(url, options);
    ultimaRespuesta = response;
    if (![429, 502, 503, 504].includes(response.status) || intento === 2) return response;
    const retryAfter = Number(response.headers.get('Retry-After'));
    const espera = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 15000)
      : 900 * (2 ** intento);
    await new Promise(resolve => setTimeout(resolve, espera));
  }
  return ultimaRespuesta;
}

/**
 * Proxy privado de IA. La clave del proveedor vive en Secret Manager y nunca
 * se entrega al navegador. Solo admite cuentas autenticadas y aprobadas.
 * Los textos periciales no se escriben en logs ni en documentos de auditoría.
 */
export const generatePeritIA = onCall(
  {
    region: 'us-central1',
    secrets: [geminiApiKey, openaiApiKey],
    maxInstances: 3,
    timeoutSeconds: 180,
    memory: '512MiB'
  },
  async request => {
    const uid = request.auth?.uid;
    if (!uid || request.auth?.token?.email_verified !== true) {
      throw new HttpsError('unauthenticated', 'Debés iniciar sesión con un correo verificado para utilizar la IA.');
    }

    const profileSnapshot = await db.doc('users/' + uid).get();
    if (!profileSnapshot.exists) {
      throw new HttpsError('permission-denied', 'La cuenta no tiene un perfil habilitado para utilizar la IA.');
    }
    const profile = profileSnapshot.data();
    if (profile.status !== 'approved' ||
        profile.termsVersion !== '2026-12-22-v2' ||
        !profile.termsAcceptedAt) {
      throw new HttpsError('permission-denied', 'La cuenta no está aprobada o no aceptó las condiciones vigentes.');
    }

    const provider = request.data?.provider;
    const model = request.data?.model;
    const systemPrompt = validarTexto(request.data?.systemPrompt, 'instrucciones', 50000);
    const userPrompt = validarTexto(request.data?.userPrompt, 'contenido', 150000);
    if (!systemPrompt.trim() || !userPrompt.trim()) {
      throw new HttpsError('invalid-argument', 'La solicitud de IA está vacía.');
    }
    if (provider === 'google' && !MODELOS_GEMINI_PERMITIDOS.has(model)) {
      throw new HttpsError('invalid-argument', 'El modelo Gemini solicitado no está habilitado en AutoPeritIA.');
    }
    if (provider === 'openai' && !MODELOS_OPENAI_PERMITIDOS.has(model)) {
      throw new HttpsError('invalid-argument', 'El modelo OpenAI solicitado no está habilitado en AutoPeritIA.');
    }
    if (!['google', 'openai'].includes(provider)) {
      throw new HttpsError('invalid-argument', 'El proveedor de IA solicitado no está habilitado.');
    }

    await controlarConsumo(uid);

    let url;
    let headers = { 'Content-Type': 'application/json' };
    let body;
    if (provider === 'google') {
      const key = geminiApiKey.value();
      if (!key) throw new HttpsError('failed-precondition', 'El servicio Gemini todavía no tiene configurada su clave segura en el servidor.');
      url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      headers['x-goog-api-key'] = key;
      body = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { maxOutputTokens: 16000, temperature: 0.25 }
      };
    } else {
      const key = openaiApiKey.value();
      if (!key) throw new HttpsError('failed-precondition', 'El servicio OpenAI todavía no tiene configurada su clave segura en el servidor.');
      url = 'https://api.openai.com/v1/responses';
      headers.Authorization = 'Bearer ' + key;
      body = { model, instructions: systemPrompt, input: userPrompt, max_output_tokens: 16000 };
    }

    let response;
    try {
      response = await fetchProveedorConReintentos(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });
    } catch (_) {
      throw new HttpsError('unavailable', 'No se pudo establecer conexión con el proveedor de IA. Los datos locales permanecen en el dispositivo.');
    }

    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) {
      const status = response.status;
      const detail = data.error?.message || data.message || 'El proveedor no informó detalles adicionales.';
      if (status === 401 || status === 403) {
        throw new HttpsError('failed-precondition', 'El proveedor rechazó la credencial o el acceso del proyecto. Revisá la configuración segura del servidor.');
      }
      if (status === 429) {
        throw new HttpsError('resource-exhausted', 'El proveedor alcanzó un límite de uso o cuota: ' + detail);
      }
      if (status === 503 || status >= 500) {
        throw new HttpsError('unavailable', 'El proveedor de IA está temporalmente saturado o no disponible. Conservá los datos locales y reintentá más tarde.');
      }
      if (status === 404) {
        throw new HttpsError('not-found', 'El modelo o endpoint no está disponible para la credencial configurada: ' + detail);
      }
      throw new HttpsError('internal', 'El proveedor no pudo completar la solicitud (HTTP ' + status + '): ' + detail);
    }

    let output = '';
    if (provider === 'google') {
      const candidate = data.candidates?.[0];
      if (candidate?.finishReason === 'MAX_TOKENS') {
        throw new HttpsError('resource-exhausted', 'Gemini alcanzó el límite de extensión de respuesta. El informe anterior se conserva.');
      }
      if (candidate?.finishReason && !['STOP', 'FINISH_REASON_UNSPECIFIED'].includes(candidate.finishReason)) {
        throw new HttpsError('failed-precondition', 'Gemini no completó la redacción (motivo: ' + candidate.finishReason + ').');
      }
      output = (data.candidates || []).flatMap(item => item.content?.parts || [])
        .filter(part => typeof part.text === 'string').map(part => part.text).join('\\n').trim();
    } else {
      output = String(data.output_text || '').trim();
      if (!output && Array.isArray(data.output)) {
        output = data.output.flatMap(item => item.content || [])
          .filter(part => part.type === 'output_text' || typeof part.text === 'string')
          .map(part => part.text || '').join('\\n').trim();
      }
      if (data.status === 'incomplete' || data.incomplete_details?.reason === 'max_output_tokens') {
        throw new HttpsError('resource-exhausted', 'OpenAI alcanzó el límite de extensión de respuesta. El informe anterior se conserva.');
      }
    }
    if (!output) throw new HttpsError('internal', 'El proveedor respondió sin devolver texto utilizable.');
    return { text: output, provider, model };
  }
);

