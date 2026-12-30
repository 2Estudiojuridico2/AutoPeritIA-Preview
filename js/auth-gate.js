// Puerta de acceso de la aplicación principal.
// No carga módulos periciales ni abre IndexedDB hasta validar Firebase Auth,
// el perfil aprobado y la aceptación vigente de condiciones.
import { firebaseConfig, recaptchaSiteKey, firebaseConfigEstaCompleta } from './firebase-config.js?v=20261220-shared-config-v1';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signOut, reload } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js';
import { initializeAppCheck, ReCaptchaV3Provider } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app-check.js';
import { getFirestore, doc, getDoc, addDoc, collection, setDoc, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js';

const TERMS_VERSION = '2026-12-22-v3';
const APP_SCRIPTS = [
  { src: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' },
  { src: './js/ai-providers.js?v=20261222-byok-interactions-v2' },
  { src: './js/ai-accidentologia-knowledge.js?v=20261230-pericial-scope-v2' },
  { src: './js/biblioteca-conocimiento.js?v=20261230-library-v15' },
  { src: './js/corrector.js?v=20261222-byok-v2' },
  { src: './js/core.js?v=20261230-tools-v1' },
  { src: './js/modelos-periciales.js?v=20261230-modelos-v6' },
  { src: './js/modelos-importador.js?v=20261230-importador-v1' },
  { src: './js/herramientas-periciales.js?v=20261230-tools-v2' },
  { src: './js/croquis.js?v=20261220-auditoria-robustez-v1' },
  { src: './js/croquis-vectorial.js?v=20261224-infinite-canvas-v1' },
  { src: './js/export.js?v=20261228-report-rules-v1' },
  { src: './js/adjuntos-local.js?v=20261230-memory-decode-v3' },
  { src: './js/db.js?v=20261230-import-json-stream-sha-v1' },
  { src: './js/archivo-fotografico.js?v=20261227-pdf-render-v3' },
  { src: './js/dispositivos.js?v=20261230-transfer-por-expediente-v1' },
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
      professionalName: profile.professionalName || '',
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

    // Biblioteca de modelos en el espacio privado de la cuenta autenticada.
    // Firestore aplica canUseAccount(uid) a tenants/{uid}/settings/*.
    window.autoperitiaModelCloud = Object.freeze({
      leer: async () => {
        const snapshot = await getDoc(doc(db, 'tenants', uidSeguro, 'settings', 'personalModels'));
        if (!snapshot.exists()) return [];
        const datos = snapshot.data();
        if (datos.schemaVersion !== 1 || !Array.isArray(datos.models)) {
          throw new Error('El formato de la biblioteca en la nube no es compatible.');
        }
        return datos.models;
      },
      guardar: async models => {
        await setDoc(doc(db, 'tenants', uidSeguro, 'settings', 'personalModels'), {
          schemaVersion: 1,
          models,
          updatedAt: serverTimestamp()
        });
      },
      fusionar: async fusionar => {
        const referencia = doc(db, 'tenants', uidSeguro, 'settings', 'personalModels');
        return runTransaction(db, async transaccion => {
          const snapshot = await transaccion.get(referencia);
          const datos = snapshot.exists() ? snapshot.data() : { schemaVersion: 1, models: [] };
          if (datos.schemaVersion !== 1 || !Array.isArray(datos.models)) {
            throw new Error('El formato de la biblioteca en la nube no es compatible.');
          }
          const modelos = fusionar(datos.models);
          transaccion.set(referencia, {
            schemaVersion: 1,
            models: modelos,
            updatedAt: serverTimestamp()
          });
          return modelos;
        });
      }
    });

    // Motor vectorial opcional: si el CDN no responde, el resto de AutoPeritIA
    // debe iniciar normalmente y el croquis anterior permanece disponible.
    try { await cargarScript({ src: 'https://cdn.jsdelivr.net/npm/konva@9.3.18/konva.min.js' }); }
    catch (error) { console.warn('Motor vectorial no disponible; se conserva el croquis anterior.', error); }
    // Motor PDF local: probar dos CDN y verificar que el bundle realmente exponga
    // la función global esperada. Un onload sin window.html2pdf no cuenta como éxito.
    const pdfUrls = [
      'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
      'https://unpkg.com/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js'
    ];
    window.AUTOPERITIA_PDF_ERROR = '';
    let pdfDisponible = false;
    const erroresPDF = [];
    for (const url of pdfUrls) {
      try {
        await cargarScript({ src: url });
        if (typeof window.html2pdf === 'function') {
          pdfDisponible = true;
          window.AUTOPERITIA_PDF_URL = url;
          break;
        }
        erroresPDF.push(url + ': el archivo cargó, pero no registró window.html2pdf');
      } catch (error) {
        erroresPDF.push(url + ': ' + String(error?.message || error));
      }
    }
    if (!pdfDisponible) {
      window.AUTOPERITIA_PDF_ERROR = erroresPDF.join(' | ') || 'No se pudo inicializar html2pdf.';
      console.error('Generador PDF no disponible:', window.AUTOPERITIA_PDF_ERROR);
    }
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
      try { window.AutoPeritIAAI?.clearSessionKeys?.(); await signOut(auth); location.replace('./inicio.html'); }
      catch (_) { logout.disabled = false; }
    });
    document.body.appendChild(logout);
    instalarReporteBeta();
  } catch (error) {
    console.error('No se pudo iniciar AutoPeritIA:', error);
    mostrarPantallaAcceso('No se pudo iniciar el entorno', 'Un componente no pudo cargarse. Actualizá la página; tus datos locales no fueron modificados.', true);
  } finally {
    appLoading = false;
  }
}


function instalarReporteBeta() {
  if (document.getElementById('autoperitiaBetaReportButton')) return;
  const button = document.createElement('button');
  button.id = 'autoperitiaBetaReportButton';
  button.type = 'button';
  button.textContent = 'Informar un problema';
  button.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9998;min-height:42px;padding:9px 13px;border:1px solid #54718f;border-radius:10px;background:#173a55;color:#edf6ff;font:700 13px system-ui,sans-serif;box-shadow:0 5px 18px #0005;';
  const dialog = document.createElement('dialog');
  dialog.id = 'autoperitiaBetaReportDialog';
  dialog.style.cssText = 'width:min(560px,calc(100% - 24px));max-height:88vh;overflow:auto;border:1px solid #54718f;border-radius:16px;padding:20px;background:#10243a;color:#edf6ff;box-shadow:0 20px 60px #0009;font:14px/1.5 system-ui,sans-serif;';
  dialog.innerHTML = `
    <form id="autoperitiaBetaReportForm">
      <h2 style="margin:0 0 8px;font-size:1.25rem">Reporte de prueba beta</h2>
      <p style="color:#bfd0e2;margin:0 0 14px">El envío es voluntario. Solo se remiten la categoría del problema, el módulo, la gravedad y datos técnicos del navegador/dispositivo. No se adjuntan tu UID, usuario, nombre, informes, fotos, croquis, COP, sumarios, dominios ni ubicaciones. No incluyas esos datos en la descripción.</p>
      <label style="display:block;margin:10px 0 5px" for="betaReportCategory">Área afectada</label>
      <select id="betaReportCategory" required style="width:100%;padding:10px;border-radius:8px">
        <option value="funcionamiento">Funcionamiento general</option><option value="datos">Guardado o datos</option><option value="fotografias">Fotografías y adjuntos</option><option value="croquis">Croquis</option><option value="sincronizacion">Respaldo o sincronización</option><option value="ia">Inteligencia artificial</option><option value="interfaz">Pantalla o navegación</option><option value="otro">Otro</option>
      </select>
      <label style="display:block;margin:10px 0 5px" for="betaReportSeverity">Gravedad</label>
      <select id="betaReportSeverity" required style="width:100%;padding:10px;border-radius:8px">
        <option value="baja">Baja — detalle menor</option><option value="media" selected>Media — dificulta una tarea</option><option value="alta">Alta — impide completar una tarea</option><option value="bloqueante">Bloqueante — impide continuar o pone datos en riesgo</option>
      </select>
      <label style="display:block;margin:10px 0 5px" for="betaReportDescription">¿Qué ocurrió? ¿Qué pasos lo provocaron?</label>
      <textarea id="betaReportDescription" required minlength="15" maxlength="2500" rows="6" style="width:100%;padding:10px;border-radius:8px;resize:vertical" placeholder="Describí el comportamiento técnico sin identificar una actuación ni a personas…"></textarea>
      <label style="display:flex;align-items:flex-start;gap:8px;margin:12px 0;color:#d9e9f7"><input type="checkbox" id="betaReportPrivacyConsent" required style="margin-top:3px"> Autorizo el envío voluntario de este reporte técnico y declaro que no contiene datos personales ni información de una pericia real.</label>
      <p id="betaReportStatus" role="status" aria-live="polite" style="min-height:22px;color:#b9d8ee"></p>
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
        <button type="button" id="betaReportCancel" style="padding:10px 14px;border-radius:8px">Cancelar</button>
        <button type="submit" id="betaReportSubmit" style="padding:10px 14px;border-radius:8px;background:#176c9f;color:white;font-weight:700">Enviar reporte</button>
      </div>
    </form>`;
  document.body.appendChild(dialog);
  document.body.appendChild(button);
  const form = dialog.querySelector('#autoperitiaBetaReportForm');
  const status = dialog.querySelector('#betaReportStatus');
  button.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('#betaReportCancel').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = dialog.querySelector('#betaReportSubmit');
    const description = dialog.querySelector('#betaReportDescription').value.trim();
    if (description.length < 15) { status.textContent = 'Describí el problema con al menos 15 caracteres.'; return; }
    if (!dialog.querySelector('#betaReportPrivacyConsent')?.checked) { status.textContent = 'Necesitás autorizar expresamente el envío del reporte técnico.'; return; }
    submit.disabled = true;
    status.textContent = 'Enviando reporte…';
    const ua = navigator.userAgent || '';
    const deviceClass = /tablet|ipad/i.test(ua) ? 'tablet' : /mobile|android|iphone/i.test(ua) ? 'mobile' : 'desktop';
    const browserFamily = /edg\//i.test(ua) ? 'edge' : /firefox\//i.test(ua) ? 'firefox' : /chrome\//i.test(ua) ? 'chrome' : /safari\//i.test(ua) ? 'safari' : 'other';
    const visibleTab = [...document.querySelectorAll('[id^="tab-"]')].find(element => !element.classList.contains('hidden'));
    try {
      await addDoc(collection(db, 'betaReports'), {
        privacyConsent: true,
        category: dialog.querySelector('#betaReportCategory').value,
        severity: dialog.querySelector('#betaReportSeverity').value,
        module: String(visibleTab?.id || 'general').slice(0, 80),
        description,
        appVersion: 'beta-2026-12-22',
        deviceClass,
        browserFamily,
        status: 'open',
        createdAt: serverTimestamp()
      });
      form.reset();
      status.textContent = 'Reporte recibido. Gracias por ayudar a mejorar AutoPeritIA.';
      setTimeout(() => dialog.close(), 1100);
    } catch (error) {
      console.error('No se pudo enviar el reporte beta:', error);
      status.textContent = error?.code === 'permission-denied'
        ? 'La cuenta no tiene permiso para enviar reportes. Verificá que las reglas de Firestore estén actualizadas.'
        : 'No se pudo enviar. Revisá la conexión y volvé a intentar.';
    } finally {
      submit.disabled = false;
    }
  });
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
      mostrarPantallaAcceso('Falta aceptar las condiciones', 'Ingresá al portal, revisá las condiciones y la guía de uso de proveedores externos, y aceptá la versión vigente antes de continuar.');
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
