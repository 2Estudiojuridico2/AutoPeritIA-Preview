// Configuración WEB compartida por el portal de cuentas y la aplicación principal.
// Valores públicos de la aplicación WEB de Firebase.
// No incluir claves privadas, service accounts ni secretos de servidor.
export const firebaseConfig = Object.freeze({
  apiKey: 'AIzaSyBrcqXA2CRwvpsNWT30Hc5lpc4yq8s-Cqg',
  authDomain: 'autoperitia-clientes.firebaseapp.com',
  projectId: 'autoperitia-clientes',
  storageBucket: 'autoperitia-clientes.firebasestorage.app',
  messagingSenderId: '677977098874',
  appId: '1:677977098874:web:7df150f4bfa4f71f1689c3'
});

// Clave pública de reCAPTCHA v3 para Firebase App Check.
// Se mantiene desactivada hasta que se configure la Site Key en Firebase.
export const recaptchaSiteKey = '';

export function firebaseConfigEstaCompleta() {
  return Object.values(firebaseConfig).every(value =>
    typeof value === 'string' && value.trim() && !value.startsWith('COMPLETAR_')
  );
}
