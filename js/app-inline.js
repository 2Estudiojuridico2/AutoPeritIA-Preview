// Utilidades de interfaz y eventos finales de la aplicación principal.
// Se mantiene separado para permitir que el control de acceso cargue la app
// únicamente después de validar la sesión y el perfil autorizado.

function imprimirAnexoFotosSolo() {
  if (typeof fotosAnexo === 'undefined' || !Array.isArray(fotosAnexo) || fotosAnexo.length === 0) {
    alert('Cargá al menos una fotografía para imprimir el Anexo I.');
    return;
  }
  if (typeof construirHTMLAnexoFotos !== 'function') {
    alert('No está disponible el generador del Anexo I. Actualizá la aplicación y volvé a intentar.');
    return;
  }

  const ventana = window.open('', '_blank', 'width=900,height=1100');
  if (!ventana) {
    alert('El navegador bloqueó la ventana de impresión. Permití las ventanas emergentes para este sitio y volvé a intentarlo.');
    return;
  }

  // El Anexo I comienza en la primera página de esta impresión independiente.
  // Los saltos posteriores se conservan para continuar en páginas sucesivas.
  const htmlAnexo = construirHTMLAnexoFotos(false)
    .replace(/page-break-before\s*:\s*always\s*;\s*break-before\s*:\s*page\s*;/gi, 'page-break-before:auto;break-before:auto;')
    .replace(/<\/script/gi, '<\\/script');

  ventana.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Anexo I — Registro fotográfico</title>
<style>
  @page { size: A4 portrait; margin: 1.2cm 1.4cm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    font-family: "Times New Roman", Times, serif;
    font-size: 12pt;
    line-height: 1.5;
    color: #000;
  }
  .anexo-fotos-pagina { page-break-inside: avoid; break-inside: avoid; width: 100%; }
  .anexo-fotos-encabezado { text-align: center; font-size: 9pt; line-height: 1.05; margin: 0 0 3pt; }
  .anexo-fotos-titulo { text-align: center; font-size: 12pt; font-weight: bold; text-decoration: underline; margin: 0 0 3pt; }
  .anexo-fotos-firma { text-align: right; font-size: 9pt; line-height: 1; margin-top: 3pt; }
  .anexo-fotos-referencia { text-align: center; font-size: 9pt; line-height: 1; margin: 0 0 5pt; }
  .anexo-fotos-tabla { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 5pt 4pt; }
  .anexo-fotos-tabla tr, .anexo-fotos-tabla td { page-break-inside: avoid; break-inside: avoid; }
  .anexo-foto-img { display: block; object-fit: contain; }
  .anexo-foto-epigrafe { font-family: "Times New Roman", serif; font-size: 9pt; line-height: 1.1; margin: 2pt 0 0; text-align: center; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>${htmlAnexo}


</body>
</html>`);
  ventana.document.close();

  const imprimirCuandoCarguenLasFotos = () => {
    if (ventana.closed) return;
    ventana.focus();
    ventana.print();
  };
  const imagenes = Array.from(ventana.document.images);
  Promise.all(imagenes.map(img => img.complete
    ? Promise.resolve()
    : new Promise(resolve => { img.onload = resolve; img.onerror = resolve; })
  )).then(imprimirCuandoCarguenLasFotos);
}


/* Autoguardado local: conserva el expediente activo sin depender de la conexión. */
(function instalarAutoguardadoPeritIA() {
  let timer = null;
  let guardando = false;
  let pendiente = false;
  let promesaGuardado = Promise.resolve(true);
  let estado = '';
  let estadoTimer = null;
  let edicionHabilitada = false;
  // Solo se habilita el autoguardado después de una edición real del expediente.
  const contador = document.getElementById('dbCounter');
  const estadoUI = document.createElement('span');
  estadoUI.id = 'estadoAutoguardado';
  estadoUI.style.cssText = 'font-size:0.78rem;color:var(--muted);';
  const destinoEstado = document.getElementById('estadoGuardadoTrabajo');
  if (destinoEstado) {
    destinoEstado.textContent = '';
    estadoUI.textContent = ' · listo para guardar cambios';
    destinoEstado.appendChild(estadoUI);
  } else if (contador?.parentNode) {
    contador.parentNode.insertBefore(estadoUI, contador.nextSibling);
  }

  function mostrarEstado(texto) {
    if (estadoTimer) {
      clearTimeout(estadoTimer);
      estadoTimer = null;
    }
    estado = texto;
    estadoUI.textContent = texto ? ' · ' + texto : '';
    estadoUI.style.color = texto.includes('error') ? 'var(--danger)' : 'var(--muted)';
    const puntoGuardado = document.getElementById('estadoGuardadoDot');
    if (puntoGuardado) {
      puntoGuardado.className = 'estado-trabajo-dot ' +
        (texto.includes('error') ? 'is-error' :
          (/confirmado|guardado/i.test(texto) ? 'is-ok' :
            (/guardando|pendiente/i.test(texto) ? 'is-warn' : '')));
    }

    if (texto === 'autoguardado confirmado ✓') {
      estadoTimer = setTimeout(() => {
        estado = '';
        estadoUI.textContent = '';
        estadoTimer = null;
      }, 4000);
    }
  }

  function hayDatos() {
    // La existencia de un ID abierto no habilita por sí sola el autoguardado.
    // Tanto los registros nuevos como los ya abiertos requieren contenido real.

    // Solo cuentan datos de trabajo reales.
    // Se excluyen los valores administrativos predeterminados y la leyenda inicial.
    const camposConDatos = [
      'numInforme','sumario','comisaria','horaArribo','consigna',
      'lugarHecho','ocularCalzada','ocularLuz','ocularEscena',
      'ocularDetalle','notasExtra','croquisCondicion',
      'croquisCooperacion','croquisActuante'
    ];
    const hayCamposCompletados = camposConDatos.some(id =>
      String(document.getElementById(id)?.value || '').trim()
    );
    const hayVehiculosDescriptos = typeof vehiculosList !== 'undefined' && Array.isArray(vehiculosList) && vehiculosList.some(v =>
      ['tipo','marcaModelo','dominio','posicionFinal','danos','sistemas']
        .some(campo => String(v?.[campo] || '').trim())
    );
    const texto = String(document.getElementById('resultadoInforme')?.innerText || '').trim();
    const hayInformeRedactado = texto &&
      !texto.startsWith('Completá los datos por solapas a la izquierda');

    return hayCamposCompletados ||
      hayVehiculosDescriptos ||
      hayInformeRedactado ||
      (typeof fotosAnexo !== 'undefined' && Boolean(fotosAnexo?.length)) ||
      (typeof elementosCroquis !== 'undefined' && Boolean(elementosCroquis?.length)) ||
      (typeof croquisFijadoDataUrl !== 'undefined' && Boolean(croquisFijadoDataUrl));
  }

  async function guardarPendiente() {
    if (guardando) {
      const anterior = await promesaGuardado;
      if (!anterior) return false;
      return pendiente ? guardarPendiente() : true;
    }
    if (!pendiente || !hayDatos()) {
      pendiente = false;
      return true;
    }
    if (!db) {
      mostrarEstado('pendiente: base local iniciando');
      return false;
    }

    guardando = true;
    pendiente = false;
    mostrarEstado('guardando…');
    promesaGuardado = (async () => {
      try {
        const ok = await guardarEnBD(true);
        mostrarEstado(ok ? 'autoguardado confirmado ✓' : 'error de autoguardado');
        return ok;
      } catch (error) {
        console.error('Error de autoguardado:', error);
        mostrarEstado('error de autoguardado');
        return false;
      } finally {
        guardando = false;
        if (pendiente) programar(0);
      }
    })();
    return promesaGuardado;
  }

  function programar(demora = 5000) {
    if (!edicionHabilitada || !hayDatos()) return;
    pendiente = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      guardarPendiente();
    }, Math.max(0, demora));
  }

  async function vaciarCola() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!pendiente && !guardando) return true;
    return guardarPendiente();
  }

  window.programarAutoguardadoPeritIA = programar;

  function observarCampo(event) {
    const campo = event.target;
    if (!(campo instanceof Element)) return;
    if (!campo.matches('input, select, textarea, [contenteditable="true"]')) return;
    if (['inputFotos','syncSalaInput','syncUrlInput','buscadorDB'].includes(campo.id)) return;
    if (!campo.closest('#tab-editor, #tab-anexo, #tab-croquis')) return;
    edicionHabilitada = true;
    programar(5000);
  }
  document.addEventListener('input', observarCampo, true);
  document.addEventListener('change', observarCampo, true);

  // Los botones y herramientas pueden modificar estructuras sin generar input/change.
  ['tab-editor','tab-anexo','tab-croquis'].forEach(id => {
    const zona = document.getElementById(id);
    zona?.addEventListener('click', event => {
      if (event.target?.closest?.('[onclick*="guardarEnBD"]')) return;
      programar(5000);
    }, true);
  });
  document.getElementById('canvasCroquis')?.addEventListener('pointerup', () => {
    edicionHabilitada = true;
    programar(5000);
  }, true);
  document.getElementById('tab-croquis')?.addEventListener('keyup', () => {
    edicionHabilitada = true;
    programar(5000);
  }, true);

  // La galería cambia al agregar, clasificar o eliminar fotografías.
  const galeria = document.getElementById('galeriaFotos');
  if (galeria && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => {
      if (typeof fotosAnexo !== 'undefined' && Array.isArray(fotosAnexo) && fotosAnexo.length) edicionHabilitada = true;
      programar(5000);
    }).observe(galeria, { childList: true, subtree: true });
  }

  // Antes de abrir otra pericia o iniciar una nueva, se confirma primero el guardado pendiente.
  const cargarOriginal = window.cargarDesdeBD;
  if (typeof cargarOriginal === 'function') {
    window.cargarDesdeBD = function(id) {
      if (!pendiente && !guardando && !timer) {
        edicionHabilitada = true;
        return cargarOriginal(id);
      }
      vaciarCola().then(ok => {
        if (ok) {
          edicionHabilitada = true;
          cargarOriginal(id);
        }
        else alert('No se pudo confirmar el autoguardado. La pericia actual permanece abierta; no se abrió otro registro para evitar perder cambios.');
      });
    };
  }

  // La sincronización remota solo puede refrescar el editor si no hay cambios locales pendientes.
  // Si el usuario está editando, el módulo de Drive conserva la versión remota como conflicto.
  window.autoperitiaTieneEdicionPendiente = () =>
    Boolean(pendiente || guardando || timer);

  window.autoperitiaRecargarPericiaActiva = id => {
    if (pendiente || guardando || timer) return false;
    if (informeActualId == null || String(informeActualId) !== String(id)) return false;
    if (typeof cargarOriginal !== 'function') return false;
    cargarOriginal(id, true);
    return true;
  };
  const nuevoOriginal = window.nuevoInforme;
  if (typeof nuevoOriginal === 'function') {
    window.nuevoInforme = function() {
      if (!pendiente && !guardando && !timer) {
        edicionHabilitada = false;
        return nuevoOriginal();
      }
      vaciarCola().then(ok => {
        if (ok) {
          edicionHabilitada = false;
          nuevoOriginal();
        }
        else alert('No se pudo confirmar el autoguardado. No se inició una pericia nueva para proteger los datos actuales.');
      });
    };
  }

  // Solicita al navegador conservar la base local y fuerza un último intento al ocultarse.
  if (typeof requestDB !== 'undefined' && requestDB?.addEventListener) requestDB.addEventListener('success', () => {
    if (navigator.storage?.persist) {
      navigator.storage.persist().then(persistente => {
        if (!persistente) console.info('El navegador no concedió almacenamiento persistente.');
      }).catch(error => console.warn('No se pudo solicitar almacenamiento persistente:', error));
    }
    if (pendiente) programar(0);
  });
  // Al pasar a segundo plano o abandonar la página, iniciar el guardado pendiente
  // inmediatamente. Programar un setTimeout(0) en pagehide podía dejarlo sin ejecutar
  // si Android suspendía la pestaña antes de despachar el temporizador.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && (pendiente || guardando || timer)) {
      vaciarCola().catch(error => console.warn('No se pudo completar el guardado al ocultar la página:', error));
    }
  });
  window.addEventListener('pagehide', () => {
    if (pendiente || guardando || timer) {
      vaciarCola().catch(error => console.warn('No se pudo completar el guardado al salir de la página:', error));
    }
  });
})();

// Navegación robusta de los menús desplegables principales.
// Se controla explícitamente el estado de <details> para evitar que una
// interacción nativa interferida por capas de estilos deje el acceso bloqueado.
(() => {
  if (window.__autoperitiaMainMenusBound) return;
  window.__autoperitiaMainMenusBound = true;

  document.addEventListener('click', event => {
    const summary = event.target instanceof Element
      ? event.target.closest('.tabs > details.mobile-tools-menu > summary')
      : null;
    if (!summary) return;

    const menu = summary.parentElement;
    if (!(menu instanceof HTMLDetailsElement)) return;

    event.preventDefault();
    const abrir = !menu.open;

    // Mantiene un solo menú principal desplegado a la vez.
    document.querySelectorAll('.tabs > details.mobile-tools-menu[open]').forEach(other => {
      if (other !== menu) {
        other.open = false;
        other.querySelector(':scope > summary')?.setAttribute('aria-expanded', 'false');
      }
    });

    menu.open = abrir;
    summary.setAttribute('aria-expanded', String(abrir));
  }, true);

  document.querySelectorAll('.tabs > details.mobile-tools-menu > summary').forEach(summary => {
    summary.setAttribute('aria-expanded', String(summary.parentElement?.open === true));
  });
})();
