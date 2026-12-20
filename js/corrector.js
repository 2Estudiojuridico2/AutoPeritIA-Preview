/* Corrector inteligente independiente: solo propone cambios en textos descriptivos del operador. */
(() => {
  'use strict';

  let campoActivo = null;
  let campoPropuesta = null;
  let textoOriginal = '';
  let textoFuentePropuesta = '';
  let sugerenciaActual = '';
  let solicitudEnCurso = null;
  const TIMEOUT_CORRECCION_MS = 60000;

  function esCampoCorregible(campo) {
    if (!(campo instanceof HTMLElement) || !document.contains(campo) || campo.disabled || campo.readOnly) return false;
    if (campo.id === 'ocularDetalle' || campo.id === 'notasExtra') return true;
    if (campo.matches('#contenedorVehiculos .vehiculo-box textarea')) return true;
    if (campo.matches('#contenedorVehiculos .vehiculo-box input[type="text"]')) {
      const etiqueta = campo.parentElement?.querySelector('label')?.textContent || '';
      return /Posición Final|Sistemas de Seguridad/i.test(etiqueta);
    }
    return false;
  }

  function estado(mensaje, tipo = '') {
    const nodo = document.getElementById('correctorEstado');
    if (!nodo) return;
    nodo.textContent = mensaje;
    nodo.dataset.estado = tipo;
  }

  function actualizarCampoActivo(campo) {
    if (!esCampoCorregible(campo)) return;
    campoActivo = campo;
    const etiqueta = campo.id === 'ocularDetalle' ? 'Inspección ocular'
      : campo.id === 'notasExtra' ? 'Notas adicionales'
      : campo.parentElement?.querySelector('label')?.textContent?.trim() || 'Texto descriptivo del vehículo';
    const destino = document.getElementById('correctorCampoActivo');
    if (destino) destino.textContent = etiqueta;
    const boton = document.getElementById('btnCorregirTexto');
    if (boton) boton.disabled = !String(campo.value || '').trim();
  }

  function montarInterfaz() {
    if (document.getElementById('panelCorrectorInteligente')) return;
    const notas = document.getElementById('notasExtra');
    if (!notas?.parentElement) return;
    const panel = document.createElement('section');
    panel.id = 'panelCorrectorInteligente';
    panel.style.cssText = 'margin:10px 0 14px;padding:12px;border:1px solid var(--border);border-radius:9px;background:rgba(37,99,235,.07);';
    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <strong>✍️ Corrección inteligente independiente</strong>
        <span id="correctorCampoActivo" style="font-size:.8rem;color:var(--muted);">Seleccioná un texto descriptivo</span>
      </div>
      <p style="margin:7px 0;font-size:.82rem;color:var(--muted);">Revisa únicamente el campo seleccionado. No modifica la plantilla, el informe generado, los datos identificatorios ni las fotografías. La propuesta se muestra antes de aplicarse.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn-primary" id="btnCorregirTexto" disabled style="flex:1 1 220px;min-height:44px;">Revisar texto seleccionado</button>
        <button type="button" class="btn-danger" id="btnCancelarCorreccion" hidden style="flex:0 0 auto;min-height:44px;">Cancelar</button>
      </div>
      <div id="correctorEstado" role="status" aria-live="polite" style="margin-top:8px;font-size:.84rem;"></div>
      <div id="correctorResultado" hidden style="margin-top:10px;">
        <label for="correctorPropuesta">Propuesta de corrección (editable antes de aceptar)</label>
        <textarea id="correctorPropuesta" rows="5" style="width:100%;"></textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button type="button" class="btn-success" id="btnAceptarCorreccion" style="flex:1;min-height:44px;">Aceptar corrección</button>
          <button type="button" class="btn-danger" id="btnRechazarCorreccion" style="flex:1;min-height:44px;">Rechazar</button>
        </div>
      </div>
    `;
    notas.parentElement.insertAdjacentElement('afterend', panel);
    document.addEventListener('focusin', event => {
      const objetivo = event.target;
      if (solicitudEnCurso && objetivo !== solicitudEnCurso.destino
        && objetivo?.matches?.('input, textarea, select, [contenteditable="true"]')) {
        cancelarCorreccion('Se cambió de campo. La solicitud fue cancelada y no se aplicará ninguna modificación.');
      }
      actualizarCampoActivo(objetivo);
    }, true);
    document.addEventListener('input', event => {
      if (event.target === campoActivo) {
        const boton = document.getElementById('btnCorregirTexto');
        if (boton) boton.disabled = !String(campoActivo.value || '').trim();
      }
    }, true);
    document.getElementById('btnCorregirTexto').addEventListener('click', corregir);
    document.getElementById('btnCancelarCorreccion').addEventListener('click', () => {
      cancelarCorreccion('Solicitud cancelada por el operador. El texto original permanece intacto.');
    });
    document.getElementById('btnAceptarCorreccion').addEventListener('click', aceptar);
    document.getElementById('btnRechazarCorreccion').addEventListener('click', rechazar);
  }

  function cancelarCorreccion(mensaje) {
    if (!solicitudEnCurso) return false;
    solicitudEnCurso.motivoCancelacion = mensaje || 'Solicitud cancelada.';
    solicitudEnCurso.controller.abort();
    estado(solicitudEnCurso.motivoCancelacion);
    return true;
  }

  async function corregir() {
    const boton = document.getElementById('btnCorregirTexto');
    const resultado = document.getElementById('correctorResultado');
    if (!esCampoCorregible(campoActivo)) {
      estado('Primero seleccioná un campo descriptivo habilitado para corrección.', 'error');
      return;
    }
    const destinoCorreccion = campoActivo;
    textoOriginal = String(destinoCorreccion.value || '').trim();
    if (!textoOriginal) {
      estado('El campo seleccionado está vacío.', 'error');
      return;
    }
    if (textoOriginal.length > 12000) {
      estado('El texto supera el límite de 12.000 caracteres. Dividilo en fragmentos.', 'error');
      return;
    }
    const api = window.AutoPeritIAAI;
    if (!api?.getConfig || !api?.generate) {
      estado('El servicio de IA todavía no está disponible. Recargá Preview.', 'error');
      return;
    }
    const config = api.getConfig();
    if (!config.apiKey) {
      estado('Ingresá y aplicá la clave API en la configuración de IA. La corrección utiliza el proveedor seleccionado.', 'error');
      return;
    }
    if (solicitudEnCurso) cancelarCorreccion('Se inició una nueva revisión. La solicitud anterior fue cancelada.');
    const solicitud = { controller: new AbortController(), destino: destinoCorreccion, motivoCancelacion: '' };
    solicitudEnCurso = solicitud;
    const botonCancelar = document.getElementById('btnCancelarCorreccion');
    boton.disabled = true;
    boton.textContent = 'Revisando…';
    if (botonCancelar) botonCancelar.hidden = false;
    resultado.hidden = true;
    estado('Analizando exclusivamente el texto seleccionado…');
    const temporizador = setTimeout(() => {
      solicitud.timedOut = true;
      solicitud.controller.abort();
    }, TIMEOUT_CORRECCION_MS);
    try {
      const texto = await api.generate({
        signal: solicitud.controller.signal,
        ...config,
        systemPrompt: 'Sos un corrector de textos técnicos periciales en español rioplatense formal. Tu tarea es corregir únicamente errores inequívocos de ortografía, tildes, tipeo, puntuación, gramática, concordancia y sintaxis, mejorando la claridad sin cambiar el contenido. REGLAS ESTRICTAS: no agregues hechos, datos, mediciones, daños, ubicaciones, tiempos, causalidades ni conclusiones; no elimines ni resumas información; no cambies cifras, nombres, dominios, siglas, marcas, modelos, lateralidad, orientación, componentes ni términos técnicos. No sustituyas palabras técnicas por sinónimos ni términos aproximados: por ejemplo, no cambies guardabarros por paragolpes, hundimiento por deformación, abrasión por roce, izquierdo por derecho ni delantero por posterior. Si una palabra parece extraña, ambigua o producto de un dictado, pero podría ser una denominación técnica, conservála sin adivinar. No expandas abreviaturas ni completes frases incompletas mediante inferencias. Conservá el grado de certeza y la distinción entre observación propia e información de terceros. Devolvé únicamente el texto corregido, sin introducciones, comillas ni explicaciones. Si no requiere cambios, devolvelo idéntico.',
        userPrompt: 'Corregí exclusivamente el siguiente texto aportado por el operador. Conservá todos sus datos y su significado:\n\n' + textoOriginal
      });
      if (solicitud.controller.signal.aborted) {
        const cancelado = new Error('La solicitud fue cancelada.');
        cancelado.name = 'AbortError';
        throw cancelado;
      }
      if (solicitudEnCurso !== solicitud) throw new Error('La solicitud dejó de ser la revisión activa. No se aplicó ninguna modificación.');
      if (!document.contains(destinoCorreccion)) throw new Error('El campo seleccionado cambió o fue retirado mientras se procesaba. No se aplicó ninguna modificación.');
      campoPropuesta = destinoCorreccion;
      textoFuentePropuesta = textoOriginal;
      sugerenciaActual = String(texto || '').trim();
      if (!sugerenciaActual) throw new Error('El proveedor no devolvió una propuesta utilizable.');
      document.getElementById('correctorPropuesta').value = sugerenciaActual;
      resultado.hidden = false;
      estado('Propuesta lista. Revisala y elegí aceptar o rechazar. El campo original todavía no fue modificado.', 'ok');
    } catch (error) {
      if (solicitud.timedOut) {
        estado('La corrección superó el límite de 60 segundos. El texto original permanece intacto; podés volver a intentarlo.', 'error');
      } else if (error?.name === 'AbortError' || solicitud.controller.signal.aborted) {
        estado(solicitud.motivoCancelacion || 'Solicitud cancelada. El texto original permanece intacto.', 'error');
      } else {
        estado('No se pudo realizar la corrección: ' + (error?.message || 'error desconocido'), 'error');
      }
    } finally {
      clearTimeout(temporizador);
      if (solicitudEnCurso === solicitud) solicitudEnCurso = null;
      if (botonCancelar) botonCancelar.hidden = true;
      boton.disabled = !String(campoActivo?.value || '').trim();
      boton.textContent = 'Revisar texto seleccionado';
    }
  }

  function aceptar() {
    if (!esCampoCorregible(campoPropuesta)) {
      estado('El campo original ya no está disponible. No se aplicó ningún cambio.', 'error');
      return;
    }
    if (String(campoPropuesta.value || '').trim() !== textoFuentePropuesta) {
      estado('El campo original cambió mientras se preparaba la propuesta. No se aplicó la corrección para evitar sobrescribir tus modificaciones; volvé a revisarlo.', 'error');
      return;
    }
    const propuesta = String(document.getElementById('correctorPropuesta')?.value || '').trim();
    if (!propuesta) {
      estado('La propuesta está vacía; no se aplicó ningún cambio.', 'error');
      return;
    }
    campoPropuesta.value = propuesta;
    campoPropuesta.dispatchEvent(new Event('input', { bubbles: true }));
    campoPropuesta.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('correctorResultado').hidden = true;
    estado('Corrección aceptada. El texto original fue reemplazado por la propuesta revisada.', 'ok');
    sugerenciaActual = '';
    campoPropuesta = null;
  }

  function rechazar() {
    document.getElementById('correctorResultado').hidden = true;
    document.getElementById('correctorPropuesta').value = '';
    sugerenciaActual = '';
    campoPropuesta = null;
    estado('Propuesta rechazada. El texto original permanece intacto.');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montarInterfaz, { once: true });
  } else {
    montarInterfaz();
  }
})();
