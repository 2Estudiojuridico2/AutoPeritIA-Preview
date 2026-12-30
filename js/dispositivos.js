/* Vinculación directa entre dispositivos mediante WebRTC DataChannel. */
(function instalarVinculacionDispositivos() {
  'use strict';

  let peer = null;
  let canal = null;
  let transferenciaEntrante = null;
  const TAMANO_FRAGMENTO_TRANSFERENCIA = 12 * 1024;
  const MAX_FRAGMENTOS_TRANSFERENCIA = 8192;
  const MAX_BYTES_TRANSFERENCIA = TAMANO_FRAGMENTO_TRANSFERENCIA * MAX_FRAGMENTOS_TRANSFERENCIA;

  function estado(texto, error) {
    const nodo = document.getElementById('estadoVinculacionPeritIA');
    if (!nodo) return;
    nodo.textContent = texto;
    nodo.style.color = error ? '#fca5a5' : '#a7f3d0';
  }

  function codificarSenal(valor) {
    const bytes = new TextEncoder().encode(JSON.stringify(valor));
    let binario = '';
    for (let i = 0; i < bytes.length; i++) binario += String.fromCharCode(bytes[i]);
    return btoa(binario);
  }

  function decodificarSenal(codigo) {
    const binario = atob(String(codigo || '').trim());
    const bytes = Uint8Array.from(binario, caracter => caracter.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function esperarRecoleccionICE(conexion) {
    if (conexion.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const limite = setTimeout(() => {
        limpiar();
        reject(new Error('La red no completó la preparación de la conexión. Verificá que ambos dispositivos estén conectados a la misma Wi-Fi.'));
      }, 30000);
      const cambio = () => {
        if (conexion.iceGatheringState === 'complete') {
          limpiar();
          resolve();
        }
      };
      function limpiar() {
        clearTimeout(limite);
        conexion.removeEventListener('icegatheringstatechange', cambio);
      }
      conexion.addEventListener('icegatheringstatechange', cambio);
    });
  }

  function prepararConexion() {
    if (!window.RTCPeerConnection) throw new Error('Este navegador no admite conexión directa WebRTC.');
    if (peer) peer.close();
    canal = null;
    peer = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    peer.addEventListener('connectionstatechange', () => {
      if (peer && peer.connectionState === 'connected') estado('Dispositivos conectados. Ya podés transferir las pericias.');
      if (peer && ['failed', 'disconnected'].includes(peer.connectionState)) {
        estado('La conexión se interrumpió. Conservá ambas bases locales y volvé a vincular.', true);
      }
    });
    return peer;
  }

  function configurarCanal(nuevoCanal) {
    canal = nuevoCanal;
    canal.binaryType = 'arraybuffer';
    canal.onopen = () => estado('Conexión establecida. Las dos bases locales siguen intactas.');
    canal.onclose = () => estado('Canal cerrado. Los datos locales permanecen guardados.');
    canal.onerror = () => estado('Se produjo un error en el canal de transferencia.', true);
    canal.onmessage = recibirMensaje;
  }

  async function prepararOferta() {
    try {
      const conexion = prepararConexion();
      configurarCanal(conexion.createDataChannel('autoperitia-transferencia', { ordered: true }));
      const oferta = await conexion.createOffer();
      await conexion.setLocalDescription(oferta);
      await esperarRecoleccionICE(conexion);
      document.getElementById('codigoVinculacionLocal').value = codificarSenal(conexion.localDescription);
      estado('Código de vinculación generado en este dispositivo. Copialo y pegalo en el otro.');
    } catch (error) {
      estado(error.message || 'No se pudo preparar la conexión.', true);
    }
  }

  async function aceptarOferta() {
    try {
      const oferta = decodificarSenal(document.getElementById('codigoVinculacionRemoto').value);
      if (!oferta || oferta.type !== 'offer' || !oferta.sdp) throw new Error('El código recibido no contiene una oferta válida.');
      const conexion = prepararConexion();
      conexion.ondatachannel = evento => configurarCanal(evento.channel);
      await conexion.setRemoteDescription(oferta);
      const respuesta = await conexion.createAnswer();
      await conexion.setLocalDescription(respuesta);
      await esperarRecoleccionICE(conexion);
      document.getElementById('codigoVinculacionLocal').value = codificarSenal(conexion.localDescription);
      estado('Respuesta generada. Copiala y pegala en el dispositivo que inició la vinculación.');
    } catch (error) {
      estado(error.message || 'No se pudo aceptar el código recibido.', true);
    }
  }

  async function aplicarRespuesta() {
    try {
      if (!peer) throw new Error('Primero prepará la conexión en este dispositivo.');
      const respuesta = decodificarSenal(document.getElementById('codigoVinculacionRemoto').value);
      if (!respuesta || respuesta.type !== 'answer' || !respuesta.sdp) throw new Error('El código recibido no contiene una respuesta válida.');
      await peer.setRemoteDescription(respuesta);
      estado('Respuesta aplicada. Esperando que se establezca el canal entre dispositivos…');
    } catch (error) {
      estado(error.message || 'No se pudo completar la vinculación.', true);
    }
  }

  function esperarCanalDisponible() {
    if (!canal || canal.readyState !== 'open') throw new Error('Primero completá la vinculación y esperá el estado «Dispositivos conectados».');
    return canal;
  }

  async function esperarBufferDisponible(conexion) {
    while (conexion.bufferedAmount > 512 * 1024) {
      if (conexion.readyState && conexion.readyState !== 'open') {
        throw new Error('La conexión entre dispositivos se cerró durante la transferencia. Los datos locales permanecen intactos.');
      }
      await new Promise((resolve, reject) => {
        const anterior = conexion.onbufferedamountlow;
        let completado = false;
        const limpiar = () => {
          if (conexion.onbufferedamountlow === liberar) conexion.onbufferedamountlow = anterior;
          conexion.removeEventListener?.('close', alCerrar);
          conexion.removeEventListener?.('error', alCerrar);
        };
        const liberar = () => {
          if (completado) return;
          completado = true;
          limpiar();
          if (conexion.readyState && conexion.readyState !== 'open') {
            reject(new Error('La conexión entre dispositivos se cerró durante la transferencia. Los datos locales permanecen intactos.'));
          } else {
            resolve();
          }
        };
        const alCerrar = () => {
          if (completado) return;
          completado = true;
          limpiar();
          reject(new Error('La conexión entre dispositivos se interrumpió durante la transferencia. Los datos locales permanecen intactos.'));
        };
        conexion.onbufferedamountlow = liberar;
        conexion.addEventListener?.('close', alCerrar, { once: true });
        conexion.addEventListener?.('error', alCerrar, { once: true });
        conexion.bufferedAmountLowThreshold = 256 * 1024;
        // El búfer puede vaciarse antes de que llegue el evento; comprobarlo
        // luego de registrar los listeners evita una espera que nunca finalizaría.
        if (conexion.readyState && conexion.readyState !== 'open') alCerrar();
        else if (conexion.bufferedAmount <= 256 * 1024) liberar();
      });
    }
  }

  let confirmacionPendiente = null;
  let recepcionActiva = null;
  const TAMANO_FRAGMENTO_TRANSFERENCIA = 12 * 1024;
  const MAX_BYTES_POR_PERICIA = 128 * 1024 * 1024;
  function esperarConfirmacion(secuencia) {
    return new Promise((resolve, reject) => {
      const limite = setTimeout(() => {
        confirmacionPendiente = null;
        reject(new Error('No llegó la confirmación de la PC para el expediente ' + (secuencia + 1) + '.'));
      }, 120000);
      confirmacionPendiente = { secuencia, resolver: r => { clearTimeout(limite); confirmacionPendiente = null; resolve(r); } };
    });
  }
  async function enviarPayloadPorRegistro(conexion, secuencia, payload) {
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    if (!bytes.length || bytes.length > MAX_BYTES_POR_PERICIA) throw new Error('El expediente ' + (secuencia + 1) + ' supera 128 MB. Se detuvo para proteger la memoria; no se modificó ninguna base.');
    const confirmacion = esperarConfirmacion(secuencia);
    conexion.send('BEGINREC|' + secuencia + '|' + bytes.length);
    for (let offset = 0; offset < bytes.length; offset += TAMANO_FRAGMENTO_TRANSFERENCIA) {
      await esperarBufferDisponible(conexion);
      conexion.send(bytes.subarray(offset, Math.min(offset + TAMANO_FRAGMENTO_TRANSFERENCIA, bytes.length)));
    }
    conexion.send('ENDREC|' + secuencia);
    const resultado = await confirmacion;
    if (!resultado.ok) throw new Error(resultado.error || 'La PC rechazó el expediente.');
    return bytes.length;
  }
  async function leerClavesInformes() {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('informes', 'readonly'), req = tx.objectStore('informes').getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || new Error('No se pudieron enumerar las pericias.'));
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura de la base local.'));
    });
  }
  async function leerRegistroPorId(id) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('informes', 'readonly'), req = tx.objectStore('informes').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('No se pudo leer una pericia.'));
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura de una pericia.'));
    });
  }
  async function leerEliminacionesLocales() {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('eliminaciones', 'readonly'), req = tx.objectStore('eliminaciones').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error || new Error('No se pudieron leer las eliminaciones.'));
      tx.onerror = () => reject(tx.error || new Error('Falló la lectura de eliminaciones.'));
    });
  }
  async function enviarPericias() {
    try {
      const conexion = esperarCanalDisponible();
      if (!db || !window.AutoPeritIAAdjuntosLocales?.hidratarRegistroDesdeAdjuntos) throw new Error('No está disponible la base local o la lectura individual de adjuntos.');
      if (typeof window.autoperitiaNormalizarEliminaciones !== 'function' || typeof calcularHuellaSHA256 !== 'function' || typeof obtenerClaveNaturalPericia !== 'function') throw new Error('Faltan funciones de integridad. Actualizá ambos dispositivos.');
      const claves = await leerClavesInformes();
      let secuencia = 0, totalBytes = 0;
      estado('Transferencia directa: preparando el primer expediente…');
      for (const clave of claves) {
        const local = await leerRegistroPorId(clave);
        if (!local) continue;
        let registro = await window.AutoPeritIAAdjuntosLocales.hidratarRegistroDesdeAdjuntos(db, local);
        registro = { ...registro }; delete registro._integridad;
        registro.identidadRegistro = registro.identidadRegistro || (typeof obtenerIdentidadLegadaPericia === 'function' ? obtenerIdentidadLegadaPericia(registro) : '') || '';
        registro._integridad = { version: 1, algoritmo: 'SHA-256',
          huella: await calcularHuellaSHA256(JSON.stringify(registro)), registroId: String(registro.id),
          identidadRegistro: String(registro.identidadRegistro || ''), claveExpediente: obtenerClaveNaturalPericia(registro) };
        totalBytes += await enviarPayloadPorRegistro(conexion, secuencia, { aplicacion: 'AutoPeritIA', tipo: 'transferencia-pericia', version: 2, informe: registro });
        secuencia++;
        estado('PC confirmó ' + secuencia + ' de ' + claves.length + ' expedientes · ' + Math.round(totalBytes / 1048576) + ' MB.');
        registro = null;
      }
      const eliminadas = window.autoperitiaNormalizarEliminaciones(await leerEliminacionesLocales());
      await enviarPayloadPorRegistro(conexion, secuencia, { aplicacion: 'AutoPeritIA', tipo: 'transferencia-eliminaciones', version: 2, eliminadas });
      estado('Transferencia terminada. La PC confirmó ' + secuencia + ' expedientes y sus eliminaciones. Ambas bases locales siguen intactas.');
    } catch (error) { estado(error.message || 'Falló la transferencia directa.', true); }
  }
  async function procesarPayloadRecibido(bytes) {
    try {
      const datos = JSON.parse(new TextDecoder().decode(bytes));
      if (!datos || datos.aplicacion !== 'AutoPeritIA' || Number(datos.version) !== 2) throw new Error('Paquete AutoPeritIA inválido.');
      let sobre;
      if (datos.tipo === 'transferencia-pericia' && datos.informe && typeof datos.informe === 'object') {
        sobre = { aplicacion: 'AutoPeritIA', tipo: 'transferencia-dispositivos', version: 1, cantidad: 1, informes: [datos.informe], eliminadas: [] };
      } else if (datos.tipo === 'transferencia-eliminaciones' && Array.isArray(datos.eliminadas)) {
        sobre = { aplicacion: 'AutoPeritIA', tipo: 'transferencia-dispositivos', version: 1, cantidad: 0, informes: [], eliminadas: datos.eliminadas };
      } else throw new Error('Tipo de paquete desconocido.');
      const archivo = new File([JSON.stringify(sobre)], 'AutoPeritIA_transferencia_parcial.json', { type: 'application/json' });
      await new Promise((resolve, reject) => {
        const ev = { target: { files: [archivo], value: '' } };
        ev.onComplete = r => r?.ok ? resolve(r) : reject(new Error(r?.error || 'La PC no confirmó el guardado.'));
        importarBackupJSON(ev);
      });
      return { ok: true };
    } catch (error) { return { ok: false, error: error?.message || String(error) }; }
  }
  async function recibirMensaje(evento) {
    if (evento.data instanceof ArrayBuffer) {
      if (!recepcionActiva) return;
      const fragmento = new Uint8Array(evento.data);
      if (recepcionActiva.recibidos + fragmento.length > recepcionActiva.bytes.length) { recepcionActiva = null; estado('Fragmento excede el tamaño declarado.', true); return; }
      recepcionActiva.bytes.set(fragmento, recepcionActiva.recibidos); recepcionActiva.recibidos += fragmento.length; return;
    }
    const p = String(evento.data || '').split('|');
    if (p[0] === 'BEGINREC') {
      const sec = Number(p[1]), tam = Number(p[2]);
      if (!Number.isSafeInteger(sec) || sec < 0 || !Number.isSafeInteger(tam) || tam < 1 || tam > MAX_BYTES_POR_PERICIA) { recepcionActiva = null; estado('Tamaño o secuencia inválidos.', true); return; }
      recepcionActiva = { secuencia: sec, bytes: new Uint8Array(tam), recibidos: 0 }; estado('Recibiendo expediente ' + (sec + 1) + '…'); return;
    }
    if (p[0] === 'ENDREC' && recepcionActiva && Number(p[1]) === recepcionActiva.secuencia) {
      const actual = recepcionActiva; recepcionActiva = null;
      const resultado = actual.recibidos === actual.bytes.length ? await procesarPayloadRecibido(actual.bytes) : { ok: false, error: 'El expediente llegó incompleto.' };
      actual.bytes = null;
      canal?.send('ACKREC|' + actual.secuencia + '|' + (resultado.ok ? '1|' : '0|') + String(resultado.error || '').replace(/[\r\n|]/g, ' '));
      estado(resultado.ok ? 'Expediente ' + (actual.secuencia + 1) + ' guardado y verificado en esta PC.' : 'Error al guardar expediente: ' + resultado.error, !resultado.ok); return;
    }
    if (p[0] === 'ACKREC' && confirmacionPendiente && Number(p[1]) === confirmacionPendiente.secuencia) {
      confirmacionPendiente.resolver({ ok: p[2] === '1', error: p.slice(3).join('|') });
    }
  }
  function copiarCodigo() {
    const campo = document.getElementById('codigoVinculacionLocal');
    if (!campo || !campo.value) {
      estado('Todavía no hay un código local para copiar.', true);
      return;
    }
    campo.focus();
    campo.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(campo.value).then(
        () => estado('Código copiado.'),
        () => estado('Seleccioná el código y copialo manualmente.')
      );
    } else {
      estado('Código seleccionado. Copialo manualmente.');
    }
  }

  function cerrarVinculacion() {
    if (peer) peer.close();
    peer = null;
    canal = null;
    transferenciaEntrante = null;
    estado('Vinculación cerrada. No se borró ninguna pericia.');
  }

  function instalarPanel() {
    const tab = document.getElementById('tab-basedatos');
    const aviso = tab && tab.querySelector('.notice-box');
    if (!aviso || document.getElementById('panelVinculacionPeritIA')) return;
    const panel = document.createElement('section');
    panel.id = 'panelVinculacionPeritIA';
    panel.style.cssText = 'margin:14px 0;padding:14px;border:1px solid var(--border);border-radius:9px;background:#172033;';
    panel.innerHTML = `
      <h3 style="margin:0 0 8px;">Vinculación directa teléfono ⇄ PC</h3>
      <p style="font-size:.88rem;color:var(--muted);">Conectá ambos dispositivos a Internet. El intercambio se establece directamente entre navegadores mediante WebRTC; no utiliza una cuenta ni un servidor de almacenamiento. La señal se intercambia copiando y pegando un código en cada equipo.</p>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>1. Vincular los dispositivos</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">En el primer dispositivo, prepará la conexión y copiá el código generado. En el segundo, pegalo y aceptá la oferta. Luego devolvé el código de respuesta al primero para completar la vinculación.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;">
            <button type="button" class="btn-primary" id="btnCrearOfertaPeritIA">Preparar este dispositivo</button>
            <button type="button" class="btn-success" id="btnAceptarOfertaPeritIA">Aceptar oferta recibida</button>
            <button type="button" class="btn-voice" id="btnAplicarRespuestaPeritIA">Aplicar respuesta recibida</button>
            <button type="button" class="btn-warning" id="btnCerrarVinculacionPeritIA">Cerrar conexión</button>
          </div>
          <label for="codigoVinculacionRemoto">Código recibido del otro dispositivo</label>
          <textarea id="codigoVinculacionRemoto" rows="3" style="width:100%;font-family:monospace;font-size:.78rem;" placeholder="Pegá aquí el código que te enviaron"></textarea>
          <label for="codigoVinculacionLocal" style="margin-top:8px;">Código generado en este dispositivo</label>
          <textarea id="codigoVinculacionLocal" rows="3" readonly style="width:100%;font-family:monospace;font-size:.78rem;" placeholder="Aquí aparecerá el código para copiar al otro dispositivo"></textarea>
          <button type="button" class="btn-voice" id="btnCopiarCodigoPeritIA" style="margin-top:8px;">Copiar mi código</button>
        </div>
      </details>

      <details class="sync-accordion" name="autoperitia-sync-options">
        <summary>2. Transferir las pericias entre dispositivos</summary>
        <div class="sync-accordion-content">
          <p style="font-size:.86rem;color:var(--muted);">La transferencia envía un expediente por vez y espera la confirmación de guardado en el otro dispositivo antes de continuar. No reúne todas las pericias y fotografías en un único archivo. No modifica la base local del emisor. Ambos dispositivos deben tener la versión actualizada de AutoPeritIA.</p>
          <button type="button" class="btn-success" id="btnEnviarPericiasPeritIA">Enviar pericias y eliminaciones</button>
          <small style="display:block;color:var(--muted);margin-top:8px;">Cada expediente se valida con SHA-256 y se incorpora mediante el importador habitual antes de continuar con el siguiente. Al final se sincronizan las eliminaciones. Los conflictos de identidad se conservan como copias separadas.</small>
        </div>
      </details>

      <p id="estadoVinculacionPeritIA" role="status" aria-live="polite" style="font-size:.86rem;margin:10px 0 0;color:#a7f3d0;">Sin vincular.</p>
    `;
    aviso.insertAdjacentElement('afterend', panel);
    document.getElementById('btnCrearOfertaPeritIA').addEventListener('click', prepararOferta);
    document.getElementById('btnAceptarOfertaPeritIA').addEventListener('click', aceptarOferta);
    document.getElementById('btnAplicarRespuestaPeritIA').addEventListener('click', aplicarRespuesta);
    document.getElementById('btnCopiarCodigoPeritIA').addEventListener('click', copiarCodigo);
    document.getElementById('btnEnviarPericiasPeritIA').addEventListener('click', enviarPericias);
    document.getElementById('btnCerrarVinculacionPeritIA').addEventListener('click', cerrarVinculacion);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalarPanel);
  else instalarPanel();
})();
