// Configuración WEB compartida por el portal de cuentas y la aplicación principal.
// Completar únicamente con los datos públicos de la aplicación WEB de Firebase.
// No incluir claves privadas, service accounts ni secretos de servidor.
export const firebaseConfig = Object.freeze({
  apiKey: 'COMPLETAR_API_KEY',
  authDomain: 'COMPLETAR_AUTH_DOMAIN',
  projectId: 'COMPLETAR_PROJECT_ID',
  appId: 'COMPLETAR_APP_ID'
});

// Clave pública de reCAPTCHA v3 para Firebase App Check.
// Se utiliza en el portal cuando se habilita el acceso por nombre de usuario.
export const recaptchaSiteKey = 'COMPLETAR_RECAPTCHA_SITE_KEY';

export function firebaseConfigEstaCompleta() {
  return Object.values(firebaseConfig).every(value =>
    typeof value === 'string' && value.trim() && !value.startsWith('COMPLETAR_')
  );
}
