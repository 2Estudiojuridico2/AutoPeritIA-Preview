// Herramientas profesionales locales: cálculos, control de calidad y biblioteca técnica.
(function () {
  'use strict';

  const numero = valor => {
    const limpio = String(valor ?? '').trim().replace(',', '.');
    if (!limpio) return NaN;
    const resultado = Number(limpio);
    return Number.isFinite(resultado) ? resultado : NaN;
  };
  const formato = (valor, decimales = 3) => new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: decimales,
    minimumFractionDigits: 0
  }).format(valor);

  function actualizarCalculoEscala() {
    const plan = numero(document.getElementById('medidaPlanoCm')?.value);
    const escala = numero(document.getElementById('escalaDenominador')?.value);
    const real = numero(document.getElementById('medidaRealM')?.value);
    const salidaPlano = document.getElementById('resultadoEscalaPlano');
    const salidaReal = document.getElementById('resultadoEscalaReal');
    if (salidaPlano) {
      salidaPlano.textContent = Number.isFinite(plan) && plan >= 0 && Number.isFinite(escala) && escala > 0
        ? formato(plan * escala / 100, 4) + ' m'
        : 'Ingresá una medida válida.';
    }
    if (salidaReal) {
      salidaReal.textContent = Number.isFinite(real) && real >= 0 && Number.isFinite(escala) && escala > 0
        ? formato(real * 100 / escala, 4) + ' cm'
        : 'Ingresá una medida válida.';
    }
  }

  function actualizarConversorUnidades() {
    const valor = numero(document.getElementById('unidadValor')?.value);
    const origen = document.getElementById('unidadOrigen')?.value || 'm';
    const salida = document.getElementById('resultadoUnidades');
    if (!salida) return;
    if (!Number.isFinite(valor)) {
      salida.textContent = 'Ingresá un valor numérico.';
      return;
    }
    const metros = valor * ({ mm: 0.001, cm: 0.01, m: 1, km: 1000 }[origen] || 1);
    salida.textContent = [
      formato(metros * 1000, 4) + ' mm',
      formato(metros * 100, 4) + ' cm',
      formato(metros, 4) + ' m',
      formato(metros / 1000, 6) + ' km'
    ].join(' · ');
  }

  function actualizarControlCalidad() {
    const checks = [...document.querySelectorAll('[data-control-calidad]')];
    const completos = checks.filter(item => item.checked).length;
    const total = checks.length;
    const texto = document.getElementById('controlCalidadEstado');
    const barra = document.getElementById('controlCalidadBarra');
    if (texto) texto.textContent = completos + ' de ' + total + ' controles revisados';
    if (barra) barra.style.width = (total ? completos / total * 100 : 0) + '%';
  }

  function filtrarBibliotecaTecnica() {
    const termino = String(document.getElementById('buscadorBibliotecaTecnica')?.value || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-AR').trim();
    const entradas = [...document.querySelectorAll('[data-termino-tecnico]')];
    let visibles = 0;
    entradas.forEach(entrada => {
      const texto = (entrada.textContent || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-AR');
      const mostrar = !termino || texto.includes(termino);
      entrada.hidden = !mostrar;
      if (mostrar) visibles++;
    });
    const estado = document.getElementById('bibliotecaTecnicaEstado');
    if (estado) estado.textContent = visibles + (visibles === 1 ? ' término' : ' términos');
  }

  function inicializar() {
    ['medidaPlanoCm', 'escalaDenominador', 'medidaRealM'].forEach(id => {
      const campo = document.getElementById(id);
      if (campo) campo.addEventListener('input', actualizarCalculoEscala);
      if (campo) campo.addEventListener('change', actualizarCalculoEscala);
    });
    ['unidadValor', 'unidadOrigen'].forEach(id => {
      const campo = document.getElementById(id);
      if (campo) campo.addEventListener('input', actualizarConversorUnidades);
      if (campo) campo.addEventListener('change', actualizarConversorUnidades);
    });
    document.querySelectorAll('[data-control-calidad]').forEach(item => item.addEventListener('change', actualizarControlCalidad));
    document.getElementById('buscadorBibliotecaTecnica')?.addEventListener('input', filtrarBibliotecaTecnica);
    actualizarCalculoEscala();
    actualizarConversorUnidades();
    actualizarControlCalidad();
    filtrarBibliotecaTecnica();
  }

  window.AutoPeritIAHerramientas = Object.freeze({
    actualizarCalculoEscala,
    actualizarConversorUnidades,
    actualizarControlCalidad,
    filtrarBibliotecaTecnica,
    inicializar
  });
  inicializar();
})();
