// Puerta de acceso de la aplicación principal.
// No carga módulos periciales ni abre IndexedDB hasta validar Firebase Auth,
// el perfil aprobado y la aceptación vigente de condiciones.
import { firebaseConfig, recaptchaSiteKey, firebaseConfigEstaCompleta } from './firebase-config.js?v=20261220-shared-config-v1';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signOut, reload } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js';
import { initializeAppCheck, ReCaptchaV3Provider } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app-check.js';
import { getFirestore, doc, getDoc } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-functions.js';

const TERMS_VERSION = '2026-12-20-v1';
const APP_SCRIPTS = [
  { src: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' },
  { src: './js/ai-providers.js?v=20261222-secure-ai-proxy-v1' },
  { src: './js/corrector.js?v=20261222-secure-ai-proxy-v1' },
  { src: './js/core.js?v=20261222-secure-ai-proxy-v1' },
  { src: './js/croquis.js?v=20261220-auditoria-robustez-v1' },
  { src: './js/export.js?v=20261220-firma-profesional-v1' },
  { src: './js/adjuntos-local.js?v=20261220-user-scope-v1' },
  { src: './js/db.js?v=20261220-import-conflict-metadata-v2' },
  { src: './js/dispositivos.js?v=20261216-limite-transferencia-v1' },
  { src: './js/nube-drive.js?v=20261220-user-scope-v3' },
  { src: './js/app-inline.js?v=20261220-app-inline-v1' }
];

let auth = null;
let db = null;
let appLoaded = false;
let authStateSequence = 0;
let appLoading = false;

function mostrarPantallaAcceso(titulo, detalle, permitirPortal = true) {
  let gate = document.getElementById('autoperitiaAccessGate');
  if (!gate) {
    gate = document.createElement('main');
    gate.id = 'autoperitiaAccessGate';
    gate.setAttribute('role', 'main');
    gate.style.cssText = 'width:min(620px,calc(100% - 32px));margin:8vh auto;padding:28px;border:1px solid #35516f;border-radius:18px;background:linear-gradient(145deg,#142943,#0d1d31);color:#edf6ff;font:15px/1.6 system-ui,sans-serif;box-shadow:0 22px 60px #0007;';
    document.body.appendChild(gate);
  }
  gate.replaceChildren();
  const logo = document.createElement('img');
  logo.src = './img/emblema-autoperitia.webp';
  logo.alt = 'AutoPeritIA';
  logo.style.cssText = 'display:block;width:86px;height:86px;object-fit:contain;margin:0 auto 14px;';
  const heading = document.createElement('h1');
  heading.textContent = titulo;
  heading.style.cssText = 'margin:0 0 10px;text-align:center;font-size:1.45rem;';
  const paragraph = document.createElement('p');
  paragraph.textContent = detalle;
  paragraph.style.cssText = 'margin:0 0 20px;color:#b8cce0;text-align:center;';
  gate.append(logo, heading, paragraph);
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;justify-content:center;gap:10px;flex-wrap:wrap;';
  if (permitirPortal) {
    const portal = document.createElement('a');
    portal.href = './clientes.html';
    portal.textContent = 'Ir a acceso y cuentas';
    portal.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 16px;border-radius:9px;background:#176c9f;color:white;text-decoration:none;font-weight:700;';
    actions.appendChild(portal);
  }
  const home = document.createElement('a');
  home.href = './inicio.html';
  home.textContent = 'Volver al inicio';
  home.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 16px;border:1px solid #49627e;border-radius:9px;color:#d7e8f8;text-decoration:none;';
  actions.appendChild(home);
  gate.appendChild(actions);
  document.documentElement.classList.remove('autoperitia-auth-lock');
  document.documentElement.classList.add('autoperitia-auth-denied');
}

function ocultarPantallaAcceso() {
  document.getElementById('autoperitiaAccessGate')?.remove();
  document.documentElement.classList.remove('autoperitia-auth-lock', 'autoperitia-auth-denied');
}

function cargarScript(config) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = config.src;
    script.async = false;
    if (config.integrity) {
      script.integrity = config.integrity;
      script.crossOrigin = 'anonymous';
    }
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No se pudo cargar un componente de AutoPeritIA.'));
    document.body.appendChild(script);
  });
}

async function iniciarAplicacion(profile, uid, isAdmin) {
  if (appLoaded || appLoading) return;
  appLoading = true;
  try {
    const uidSeguro = String(uid || '');
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(uidSeguro)) {
      throw new Error('El identificador de cuenta no es compatible con el aislamiento local.');
    }
    window.AUTOPERITIA_UID = uidSeguro;
    window.AUTOPERITIA_ES_ADMIN = isAdmin;
    window.AUTOPERITIA_PERFIL = {
      displayName: profile.displayName || '',
      hierarchy: profile.hierarchy || '',
      legajo: profile.legajo || '',
      professionalTitle: profile.professionalTitle || '',
      specialization: profile.specialization || '',
      professionalSignature: profile.professionalSignature || ''
    };
    const nombreLegajo = String(profile.legajo || '').trim();
    const etiquetaLegajo = nombreLegajo
      ? (/\bLP\b/i.test(nombreLegajo) ? nombreLegajo : 'LP ' + nombreLegajo)
      : '';
    const identidadEncabezado = [profile.hierarchy, profile.displayName, etiquetaLegajo]
      .map(value => String(value || '').trim()).filter(Boolean).join(' ');
    const campoIdentidad = document.getElementById('peritoActuanteIdentidad');
    if (campoIdentidad) campoIdentidad.textContent = identidadEncabezado || 'Usuario autorizado';

    // La cuenta administradora conserva íntegra la base histórica; cada invitado
    // recibe una base nueva e independiente, sin copiar registros de terceros.
    window.AUTOPERITIA_DB_NAME = isAdmin
      ? 'PericiasVialesCABA_DB'
      : 'PericiasVialesCABA_DB_' + uidSeguro;
    window.AUTOPERITIA_STORAGE_PREFIX = isAdmin ? '' : 'autoperitia_user_' + uidSeguro + '_';
    window.autoperitiaStorageKey = key => window.AUTOPERITIA_STORAGE_PREFIX + String(key);

    for (const script of APP_SCRIPTS) await cargarScript(script);

    // core.js asigna window.onload. Como la carga autenticada ocurre después
    // del parseo del documento, se ejecuta explícitamente una sola vez aquí.
    if (typeof window.onload === 'function') {
      const onload = window.onload;
      window.onload = null;
      onload.call(window, new Event('load'));
    }
    appLoaded = true;
    ocultarPantallaAcceso();

    const logout = document.createElement('button');
    logout.type = 'button';
    logout.textContent = 'Cerrar sesión';
    logout.setAttribute('aria-label', 'Cerrar sesión de AutoPeritIA');
    logout.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;min-height:42px;padding:9px 13px;border:1px solid #54718f;border-radius:10px;background:#10243a;color:#edf6ff;font:700 13px system-ui,sans-serif;box-shadow:0 5px 18px #0005;';
    logout.addEventListener('click', async () => {
      logout.disabled = true;
      try { await signOut(auth); location.replace('./inicio.html'); }
      catch (_) { logout.disabled = false; }
    });
    document.body.appendChild(logout);
  } catch (error) {
    console.error('No se pudo iniciar AutoPeritIA:', error);
    mostrarPantallaAcceso('No se pudo iniciar el entorno', 'Un componente no pudo cargarse. Actualizá la página; tus datos locales no fueron modificados.', true);
  } finally {
    appLoading = false;
  }
}

async function validarCuenta(user, sequence) {
  if (!user) {
    location.replace('./inicio.html');
    return;
  }
  try {
    await reload(user);
  } catch (_) {
    mostrarPantallaAcceso('No se pudo verificar la cuenta', 'Necesitás conexión para confirmar el estado de tu correo y autorización. Intentá nuevamente.');
    return;
  }
  if (sequence !== authStateSequence || auth.currentUser?.uid !== user.uid) return;
  if (!user.emailVerified) {
    mostrarPantallaAcceso('Verificá tu correo', 'La cuenta todavía no tiene el correo verificado. Completá la verificación desde el portal de acceso.');
    return;
  }

  try {
    const profileSnapshot = await getDoc(doc(db, 'users', user.uid));
    if (sequence !== authStateSequence || auth.currentUser?.uid !== user.uid) return;
    if (!profileSnapshot.exists()) {
      mostrarPantallaAcceso('Perfil pendiente', 'Completá tus datos personales y profesionales desde el portal. Todavía no hay un perfil habilitado para esta cuenta.');
      return;
    }
    const profile = profileSnapshot.data();
    if (profile.status !== 'approved') {
      const statusText = profile.status === 'suspended' ? 'La cuenta está suspendida.' :
        profile.status === 'rejected' ? 'La solicitud de acceso fue rechazada.' :
        'La cuenta todavía no fue aprobada por el titular.';
      mostrarPantallaAcceso('Cuenta sin autorización', statusText + ' El acceso al entorno pericial permanece bloqueado.');
      return;
    }
    if (profile.termsVersion !== TERMS_VERSION || !profile.termsAcceptedAt) {
      mostrarPantallaAcceso('Falta aceptar las condiciones', 'Ingresá al portal, revisá el descargo y la guía de Gemini, y aceptá la versión vigente antes de continuar.');
      return;
    }

    const roleSnapshot = await getDoc(doc(db, 'roles', user.uid));
    if (sequence !== authStateSequence || auth.currentUser?.uid !== user.uid) return;
    const role = roleSnapshot.exists() ? roleSnapshot.data() : null;
    const isAdmin = role?.role === 'admin' && role?.active === true;
    await iniciarAplicacion(profile, user.uid, isAdmin);
  } catch (error) {
    console.error('No se pudo validar la cuenta AutoPeritIA:', error);
    mostrarPantallaAcceso('No se pudo validar el acceso', 'Firebase no pudo confirmar el estado de tu cuenta. Revisá la conexión e intentá nuevamente.', true);
  }
}

if (!firebaseConfigEstaCompleta()) {
  mostrarPantallaAcceso('Configuración pendiente', 'El acceso multiusuario está preparado, pero falta completar la configuración WEB de Firebase en js/firebase-config.js. Por seguridad, el entorno pericial permanece bloqueado hasta entonces.', false);
} else {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    const functions = getFunctions(app, 'us-central1');
    const generatePeritIA = httpsCallable(functions, 'generatePeritIA', { timeout: 180000 });
    window.AutoPeritIAAIProxy = {
      generate: async payload => {
        if (!auth.currentUser) throw new Error('La sesión de usuario no está autenticada.');
        const response = await generatePeritIA({
          provider: payload.provider,
          model: payload.model,
          systemPrompt: payload.systemPrompt,
          userPrompt: payload.userPrompt
        });
        return response.data?.text || '';
      }
    };
    if (recaptchaSiteKey && !recaptchaSiteKey.startsWith('COMPLETAR_')) {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true
      });
    }
    db = getFirestore(app);
    onAuthStateChanged(auth, user => {
      const sequence = ++authStateSequence;
      validarCuenta(user, sequence);
    });
  } catch (error) {
    console.error('No se pudo inicializar Firebase para AutoPeritIA:', error);
    mostrarPantallaAcceso('Servicio de identidad no disponible', 'No se pudo iniciar Firebase. Revisá la configuración WEB del proyecto.');
  }
}
