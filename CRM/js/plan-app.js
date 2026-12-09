/* =====================================================================
   RUMBO CRM · Planificación: aplicación
   Entrada con clave, barra de herramientas, deshacer y rehacer, ficha de
   actividad, "Mover a…", metas, listas, historial de versiones, Excel y
   aviso cuando otra persona guarda al mismo tiempo.
   ===================================================================== */
(function (C) {
  'use strict';

  var $ = C.$, $$ = C.$$, esc = C.esc;
  var PREFS = 'rcrm-preferencias';
  var EXCEL = {
    src: 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.mini.min.js',
    integridad: 'sha384-NG/W3xvO3ynQEcDQYIOcZTXRtwUs83cLv1FIl9PuqWPDuNhsMRF6wutlNLFwlb71'
  };

  var S = C.S = {
    datos: null, adaptador: null, modo: 'github', usuario: '', puedeEditar: false,
    pestana: 'visual', vista: 'tablero', qMovil: 1, lineaQ: 0,
    filtros: { texto: '', lineas: {}, modalidades: {}, estado: '' },
    deshacer: [], rehacer: [], sesion: [],
    punteroFino: false, angosto: false, ancho: 0
  };

  // ── Preferencias de vista (solo en este navegador) ───────────────────
  function leerPreferencias() {
    try {
      var p = JSON.parse(localStorage.getItem(PREFS)) || {};
      if (p.pestana === 'tabla' || p.pestana === 'visual') S.pestana = p.pestana;
      if (p.vista === 'linea' || p.vista === 'tablero') S.vista = p.vista;
      if (p.qMovil >= 1 && p.qMovil <= 4) S.qMovil = p.qMovil;
      if (p.lineaQ >= 0 && p.lineaQ <= 4) S.lineaQ = p.lineaQ;
    } catch (e) { /* nada */ }
  }
  function guardarPreferencias() {
    try { localStorage.setItem(PREFS, JSON.stringify({ pestana: S.pestana, vista: S.vista, qMovil: S.qMovil, lineaQ: S.lineaQ })); } catch (e) { /* nada */ }
  }
  function medir() {
    var antes = S.angosto + '|' + S.punteroFino + '|' + (S.ancho < 1000);
    S.ancho = window.innerWidth;
    S.angosto = S.ancho <= 760;
    S.punteroFino = window.matchMedia('(pointer: fine)').matches;
    if (S.ancho < 1000 && !S.lineaQ) S.lineaQ = S.qMovil || 1;
    return antes !== S.angosto + '|' + S.punteroFino + '|' + (S.ancho < 1000);
  }

  // ── Datos y cambios ──────────────────────────────────────────────────
  function buscarEn(d, id) {
    for (var i = 0; i < d.actividades.length; i++) if (d.actividades[i].id === id) return d.actividades[i];
    return null;
  }
  function buscar(id) { return S.datos ? buscarEn(S.datos, id) : null; }

  var pintarPendiente = null;
  function programarPintado() {
    clearTimeout(pintarPendiente);
    pintarPendiente = setTimeout(pintar, 0);
  }

  // Aplica un cambio como un solo paso de Deshacer. fn puede editar d o devolver datos nuevos.
  function cambiar(etiqueta, fn) {
    if (!S.puedeEditar || !S.datos) return false;
    var antes = C.clonar(S.datos), textoAntes = JSON.stringify(antes);
    var nuevo = fn(S.datos);
    S.datos = C.normalizarDatos(nuevo || S.datos);
    if (JSON.stringify(S.datos) === textoAntes) return false;
    S.deshacer.push({ datos: antes, etiqueta: etiqueta });
    if (S.deshacer.length > 60) S.deshacer.shift();
    S.rehacer = [];
    S.sesion.unshift({ etiqueta: etiqueta, hora: Date.now() });
    if (S.sesion.length > 40) S.sesion.pop();
    C.marcarCambio(etiqueta);
    programarPintado();
    return true;
  }
  function deshacer() {
    if (!S.puedeEditar) return;
    var p = S.deshacer.pop();
    if (!p) return;
    S.rehacer.push({ datos: C.clonar(S.datos), etiqueta: p.etiqueta });
    S.datos = p.datos;
    S.sesion.unshift({ etiqueta: 'Deshace: ' + p.etiqueta, hora: Date.now() });
    C.marcarCambio('Deshace: ' + p.etiqueta);
    pintar();
    C.toast('Se deshizo: ' + p.etiqueta + '.', 'ok');
  }
  function rehacer() {
    if (!S.puedeEditar) return;
    var p = S.rehacer.pop();
    if (!p) return;
    S.deshacer.push({ datos: C.clonar(S.datos), etiqueta: p.etiqueta });
    S.datos = p.datos;
    S.sesion.unshift({ etiqueta: 'Rehace: ' + p.etiqueta, hora: Date.now() });
    C.marcarCambio('Rehace: ' + p.etiqueta);
    pintar();
    C.toast('Se rehízo: ' + p.etiqueta + '.', 'ok');
  }
  var DESHACER = { texto: 'Deshacer', fn: function () { deshacer(); } };

  // Mover una actividad a un mes o al "sin mes" de un Q (tablero, línea de tiempo, tabla y "Mover a…")
  function soltar(id, zona, idx, ids, o) {
    var a = buscar(id);
    if (!a) return;
    var anio = S.datos.anio;
    var res = zona.tipo === 'q' ? { cuando: C.aSoloQ(zona.valor), aviso: '' } : C.moverAMes(a.cuando, zona.valor, anio);
    var linea = o && o.linea && o.linea !== a.linea ? o.linea : '';
    var cambiaFecha = JSON.stringify(res.cuando) !== JSON.stringify(a.cuando);
    var orden = null;
    if (ids && isFinite(idx)) {
      orden = ids.filter(function (x) { return x !== id; });
      orden.splice(Math.max(0, Math.min(idx, orden.length)), 0, id);
    }
    var partes = [];
    if (cambiaFecha) partes.push(C.textoDestino(res.cuando));
    if (linea) partes.push('a la línea ' + linea);
    var etiqueta = partes.length ? 'Mueve «' + a.titulo + '» ' + partes.join(' y ') : 'Ordena «' + a.titulo + '»';
    var titulo = a.titulo;
    var hubo = cambiar(etiqueta, function (d) {
      var x = buscarEn(d, id);
      x.cuando = res.cuando;
      if (linea) x.linea = linea;
      if (orden) orden.forEach(function (k, i) { var y = buscarEn(d, k); if (y) y.orden = i * 10; });
    });
    if (hubo && partes.length) {
      C.toast('«' + titulo + '» pasó ' + partes.join(' y ') + '.' + (res.aviso ? ' ' + res.aviso : ''), res.aviso ? 'aviso' : 'ok', DESHACER);
    }
  }

  var NOMBRE_CAMPO = {
    linea: 'la línea', modalidad: 'la modalidad', tipo: 'el tipo', titulo: 'el nombre', publico: 'el público',
    lugar: 'el lugar', costo: 'el costo', estado: 'el estado', area: 'el área', persona: 'la persona', notas: 'las notas'
  };
  function cambiarCampo(id, campo, valor) {
    var a = buscar(id);
    if (!a) return;
    var anio = S.datos.anio, r;
    if (campo === 'q' || campo === 'mes') {
      if (!valor) return;
      r = campo === 'q' ? C.desplazarQ(a.cuando, +valor, anio) : C.moverAMes(a.cuando, +valor, anio);
      var titulo = a.titulo;
      if (cambiar('Mueve «' + titulo + '» ' + C.textoDestino(r.cuando), function (d) { buscarEn(d, id).cuando = r.cuando; }) && r.aviso) {
        C.toast(r.aviso, 'aviso', DESHACER);
      }
      return;
    }
    if (!NOMBRE_CAMPO[campo]) return;
    valor = campo === 'notas' ? String(valor) : String(valor).replace(/\s+/g, ' ').trim();
    if (campo === 'titulo' && !valor) {
      C.toast('El nombre de la actividad no puede quedar vacío.', 'error');
      pintar();
      return;
    }
    cambiar('Cambia ' + NOMBRE_CAMPO[campo] + ' de «' + a.titulo + '»', function (d) { buscarEn(d, id)[campo] = valor; });
  }

  function duplicar(id, abrir) {
    var a = buscar(id);
    if (!a) return;
    var copia = C.clonar(a);
    copia.id = C.uid();
    copia.titulo = (a.titulo + ' (copia)').slice(0, 200);
    copia.orden = a.orden + 1;
    if (cambiar('Duplica «' + a.titulo + '»', function (d) { d.actividades.push(copia); })) {
      if (abrir) abrirFicha(copia.id);
      else C.toast('Se duplicó «' + a.titulo + '».', 'ok', DESHACER);
    }
  }
  function eliminar(id, alTerminar) {
    var a = buscar(id);
    if (!a) return;
    C.confirmar({
      titulo: 'Eliminar actividad',
      texto: 'Se eliminará «' + a.titulo + '» (' + C.textoCuando(a.cuando) + '). Si te equivocas, toca Deshacer.',
      si: 'Eliminar', peligro: true
    }).then(function (si) {
      if (!si) return;
      var titulo = a.titulo;
      if (cambiar('Elimina «' + titulo + '»', function (d) { d.actividades = d.actividades.filter(function (x) { return x.id !== id; }); })) {
        C.toast('Se eliminó «' + titulo + '».', 'ok', DESHACER);
        if (alTerminar) alTerminar();
      }
    });
  }

  // ── Pintar ───────────────────────────────────────────────────────────
  function recordarFoco() {
    var ae = document.activeElement;
    if (!ae || ae === document.body) return null;
    var dueno = ae.closest && ae.closest('[data-id]');
    if (dueno && ae.getAttribute('data-campo')) return '[data-id="' + dueno.getAttribute('data-id') + '"] [data-campo="' + ae.getAttribute('data-campo') + '"]';
    var claves = ['data-abrir', 'data-mover', 'data-cuando', 'data-duplicar', 'data-filtro-linea', 'data-filtro-mod'];
    for (var i = 0; i < claves.length; i++) {
      var v = ae.getAttribute(claves[i]);
      if (v) return '[' + claves[i] + '="' + v.replace(/["\\]/g, '\\$&') + '"]';
    }
    return null;
  }
  function devolverFoco(sel) {
    if (!sel || $('.modal-fondo')) return;
    var el = null;
    try { el = $(sel); } catch (e) { el = null; }
    if (el && el !== document.activeElement) el.focus({ preventScroll: true });
  }

  function pintar() {
    clearTimeout(pintarPendiente);
    if (!S.datos) { pintarVacio(); return; }
    var foco = recordarFoco();
    $('#vacio').hidden = true;
    $('#zonaPlan').hidden = false;
    $('#tAnio').textContent = S.datos.anio;
    pintarBarra();
    C.vistas.leyenda($('#leyenda'));
    var visual = S.pestana === 'visual';
    $('#tabVisual').classList.toggle('on', visual);
    $('#tabTabla').classList.toggle('on', !visual);
    $('#tabVisual').setAttribute('aria-selected', visual);
    $('#tabTabla').setAttribute('aria-selected', !visual);
    $('#tabVisual').tabIndex = visual ? 0 : -1;
    $('#tabTabla').tabIndex = visual ? -1 : 0;
    $('#panelVisual').hidden = !visual;
    $('#panelTabla').hidden = visual;
    if (visual) {
      C.vistas.resumen($('#resumen'));
      pintarSegmentos();
      if (S.vista === 'tablero') C.vistas.tablero($('#vistaCont'));
      else C.vistas.linea($('#vistaCont'));
    } else {
      $('#ayudaTabla').textContent = S.angosto
        ? 'Toca una actividad para ver o cambiar todos sus datos.'
        : S.puedeEditar
          ? 'Escribe directo en las celdas. Arrastra una fila desde su asa para llevarla a otro mes. Para cambiar la fecha, toca la celda Fecha.'
          : 'Toca el ojo de una fila para ver su ficha completa.';
      C.vistas.tabla($('#tablaCont'));
    }
    devolverFoco(foco);
  }

  function pintarBarra() {
    var ed = S.puedeEditar, total = S.datos.actividades.length, vis = C.vistas.visibles().length;
    $('#btnNueva').hidden = !ed;
    $('#btnDeshacer').hidden = !ed;
    $('#btnRehacer').hidden = !ed;
    $('#btnDeshacer').disabled = !S.deshacer.length;
    $('#btnRehacer').disabled = !S.rehacer.length;
    $('#btnDeshacer').title = S.deshacer.length ? 'Deshacer: ' + S.deshacer[S.deshacer.length - 1].etiqueta : 'Nada que deshacer';
    $('#btnRehacer').title = S.rehacer.length ? 'Rehacer: ' + S.rehacer[S.rehacer.length - 1].etiqueta : 'Nada que rehacer';
    $$('#menuMas [data-editor]').forEach(function (b) { b.hidden = !ed; });
    var fe = $('#fEstado'), actual = S.filtros.estado;
    fe.innerHTML = '<option value="">Todos los estados</option>' + S.datos.listas.estados.map(function (e) {
      return '<option value="' + esc(e.nombre) + '"' + (e.nombre === actual ? ' selected' : '') + '>' + esc(e.nombre) + '</option>';
    }).join('');
    if (document.activeElement !== $('#fBuscar')) $('#fBuscar').value = S.filtros.texto;
    var filtrado = C.vistas.hayFiltros();
    $('#filtroInfo').hidden = !filtrado;
    $('#contador').textContent = 'Mostrando ' + vis + ' de ' + total + ' actividades.';
  }

  function pintarSegmentos() {
    var tablero = S.vista === 'tablero';
    $$('#segVista button').forEach(function (b) {
      var on = b.getAttribute('data-v') === S.vista;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    var seg = $('#segQ'), html = '';
    if (tablero) {
      for (var q = 1; q <= 4; q++) html += '<button type="button" data-q="' + q + '" class="' + (S.qMovil === q ? 'on' : '') + '" aria-pressed="' + (S.qMovil === q) + '">Q' + q + '</button>';
      seg.className = 'seg solo-movil';
    } else {
      if (S.ancho >= 1000) html += '<button type="button" data-lq="0" class="' + (!S.lineaQ ? 'on' : '') + '" aria-pressed="' + !S.lineaQ + '">Año completo</button>';
      for (var t = 1; t <= 4; t++) html += '<button type="button" data-lq="' + t + '" class="' + (S.lineaQ === t ? 'on' : '') + '" aria-pressed="' + (S.lineaQ === t) + '">Q' + t + '</button>';
      seg.className = 'seg';
    }
    seg.innerHTML = html;
    seg.setAttribute('aria-label', tablero ? 'Trimestre que se muestra' : 'Periodo de la línea de tiempo');
  }

  function pintarVacio() {
    $('#zonaPlan').hidden = true;
    var v = $('#vacio');
    v.hidden = false;
    v.innerHTML = '<div class="bloque vacio-plan">' +
      '<i class="ti ti-calendar-plus vacio-ico" aria-hidden="true"></i>' +
      '<h2>Aún no hay una planificación guardada</h2>' +
      (S.puedeEditar
        ? '<p class="p-sub">Empieza con el plan inicial 2027: las actividades del Excel, las internas del equipo y las de financiamiento. Luego muévelas como quieras.</p>' +
          '<div class="vacio-acc"><button class="btn btn-primary" type="button" id="btnInicial"><i class="ti ti-sparkles" aria-hidden="true"></i> Cargar el plan inicial 2027</button>' +
          '<button class="btn btn-line" type="button" id="btnImportarVacio"><i class="ti ti-file-upload" aria-hidden="true"></i> Importar desde Excel</button>' +
          '<button class="btn btn-line" type="button" id="btnBlanco">Empezar en blanco</button></div>'
        : '<p class="p-sub">Cuando un administrador la cree, la verás aquí.</p>') +
    '</div>';
    if (!S.puedeEditar) return;
    $('#btnInicial').addEventListener('click', function () { cargarInicial(false, this); });
    $('#btnBlanco').addEventListener('click', function () { cargarInicial(true, this); });
    $('#btnImportarVacio').addEventListener('click', function () { $('#inputExcel').click(); });
  }
  function cargarInicial(enBlanco, btn) {
    C.cargando(btn, true, 'Cargando…');
    fetch('plan-inicial-2027.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('sin archivo');
      return r.json();
    }).then(function (plan) {
      if (enBlanco) plan.actividades = [];
      S.datos = C.normalizarDatos(plan);
      S.deshacer = [];
      S.rehacer = [];
      var etiqueta = enBlanco ? 'Crea la planificación en blanco' : 'Carga el plan inicial 2027';
      S.sesion.unshift({ etiqueta: etiqueta, hora: Date.now() });
      C.marcarCambio(etiqueta);
      pintar();
      C.toast(enBlanco ? 'Planificación en blanco lista.' : 'Plan inicial cargado: ' + S.datos.actividades.length + ' actividades.', 'ok');
    }).catch(function () {
      C.cargando(btn, false);
      C.toast('No pudimos abrir el plan inicial. Recarga la página e intenta de nuevo.', 'error');
    });
  }

  // ── Estado de guardado ───────────────────────────────────────────────
  function pintarEstado(estado, texto) {
    var el = $('#estGuardado');
    if (!el) return;
    // Ícono y texto van separados: el texto completo en un solo span para que el espacio entre partes sea el normal
    var donde = '<span class="solo-ancho">' + (S.modo === 'local' ? ' en este navegador' : ' en GitHub') + '</span>';
    var ico, txt, clase = estado;
    if (!S.puedeEditar && estado !== 'error') { ico = '<i class="ti ti-eye" aria-hidden="true"></i>'; txt = 'Solo lectura'; clase = 'lectura'; }
    else if (estado === 'ok') { ico = '<i class="ti ti-circle-check" aria-hidden="true"></i>'; txt = 'Guardado' + donde; }
    else if (estado === 'pendiente') { ico = '<i class="ti ti-clock" aria-hidden="true"></i>'; txt = 'Cambios por guardar'; }
    else if (estado === 'guardando') { ico = '<span class="spin" aria-hidden="true"></span>'; txt = 'Guardando…'; }
    else if (estado === 'choque') { ico = '<i class="ti ti-alert-triangle" aria-hidden="true"></i>'; txt = 'Otra persona guardó<span class="solo-ancho">. Toca para resolver</span>'; }
    else { ico = '<i class="ti ti-alert-triangle" aria-hidden="true"></i>'; txt = esc(texto || 'No pudimos guardar.'); }
    el.className = 'crm-est ' + clase;
    el.innerHTML = ico + '<span class="est-txt">' + txt + '</span>';
    el.disabled = estado !== 'choque' && estado !== 'error';
  }

  // ── Entrada ──────────────────────────────────────────────────────────
  function mostrar(id) {
    ['vCargando', 'vEntrada', 'vApp'].forEach(function (v) { $('#' + v).hidden = v !== id; });
  }
  function mostrarEntrada(aviso, tipo) {
    mostrar('vEntrada');
    var a = $('#entradaAviso');
    a.hidden = !aviso;
    a.className = 'alert mb ' + (tipo === 'error' ? 'alert-r' : 'alert-y');
    a.innerHTML = aviso ? '<i class="ti ti-' + (tipo === 'error' ? 'alert-circle' : 'info-circle') + '" aria-hidden="true"></i><div>' + esc(aviso) + '</div>' : '';
    setTimeout(function () { $('#en-clave').focus(); }, 30);
  }
  function mensajeFalla(e) {
    switch (e && e.codigo) {
      case 'clave': return 'La clave no es válida o ya venció. Crea una nueva en GitHub y pégala aquí.';
      case 'no-existe': return 'Tu clave no tiene acceso al repositorio ' + C.GH.repo + '. Revisa que lo hayas elegido al crearla.';
      case 'permiso': return 'Tu clave no tiene permiso para leer el repositorio ' + C.GH.repo + '.';
      case 'red': return 'Sin conexión. Revisa tu internet e intenta de nuevo.';
      case 'limite': return 'GitHub pidió una pausa por muchas consultas. Espera unos minutos e intenta de nuevo.';
      default: return 'No pudimos conectar con GitHub. Intenta de nuevo en un momento.';
    }
  }

  // "usuario" llega cuando la clave ya se revisó en la entrada, para no preguntarle dos veces a GitHub
  function entrar(adaptador, automatico, usuario) {
    mostrar('vCargando');
    S.adaptador = adaptador;
    S.modo = adaptador.modo;
    return (usuario ? Promise.resolve(usuario) : adaptador.verificar()).then(function (u) {
      S.usuario = u.login;
      S.puedeEditar = !!u.puedeEditar;
      return adaptador.cargar();
    }).then(function (r) {
      S.datos = r.datos ? C.normalizarDatos(r.datos) : null;
      S.deshacer = [];
      S.rehacer = [];
      C.iniciarGuardado({
        adaptador: adaptador, version: r.version,
        obtener: function () {
          var d = C.clonar(S.datos);
          d.actualizado = new Date().toISOString();
          d.actualizado_por = S.usuario;
          return d;
        },
        alEstado: pintarEstado, alChoque: alChoque, alFalla: alFalla
      });
      $('#uNombre').textContent = S.modo === 'local' ? 'Modo de prueba' : '@' + S.usuario;
      $('#bannerPrueba').hidden = S.modo !== 'local';
      $('#avisoLectura').hidden = S.puedeEditar;
      $('#btnSalir').innerHTML = S.modo === 'local' ? 'Salir<span class="solo-ancho"> del modo de prueba</span>' : 'Salir';
      mostrar('vApp');
      pintarEstado('ok');
      pintar();
      iniciarRevision();
    }).catch(function (e) {
      if (adaptador.modo === 'local') { mostrarEntrada('No pudimos abrir el modo de prueba. ' + mensajeFalla(e), 'error'); return; }
      if (e && (e.codigo === 'clave' || e.codigo === 'no-existe')) C.borrarClave();
      mostrarEntrada(automatico && e && e.codigo === 'clave' ? 'Tu clave venció o ya no es válida. Pega una nueva para entrar.' : mensajeFalla(e), 'error');
    });
  }

  function enlazarEntrada() {
    $('#formEntrada').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('#en-clave'), clave = input.value.trim(), btn = $('#btnEntrar');
      if (!clave) {
        input.classList.add('invalido');
        input.focus();
        C.toast('Pega tu clave de GitHub para entrar.', 'error');
        return;
      }
      if (/\s/.test(clave) || clave.length < 20) {
        input.classList.add('invalido');
        C.toast('Esa clave parece incompleta. Cópiala de nuevo desde GitHub.', 'error');
        return;
      }
      input.classList.remove('invalido');
      C.cargando(btn, true, 'Revisando tu clave…');
      var gh = C.crearGitHub(clave);
      gh.verificar().then(function (u) {
        C.guardarClave(clave, $('#en-recordar').checked);
        input.value = '';
        C.cargando(btn, false);
        entrar(gh, false, u);
      }, function (err) {
        C.cargando(btn, false);
        mostrarEntrada(mensajeFalla(err), 'error');
      });
    });
    $('#en-clave').addEventListener('input', function () { this.classList.remove('invalido'); });
  }

  function salir() {
    var ir = function () {
      clearInterval(revisor);
      if (S.modo === 'local') { location.href = location.pathname; return; }
      C.borrarClave();
      S.datos = null;
      S.adaptador = null;
      mostrarEntrada('Saliste. Tu clave se borró de este navegador.');
    };
    if (C.hayPendientes()) {
      C.confirmar({ titulo: 'Hay cambios sin guardar', texto: 'Si sales ahora, tus últimos cambios se pierden. ¿Esperamos a que se guarden?', si: 'Salir igual', no: 'Esperar', peligro: true })
        .then(function (si) { if (si) ir(); else C.guardarYa(); });
    } else ir();
  }

  // ── Otra persona guardó / fallas ─────────────────────────────────────
  function alChoque() {
    var m = C.modal({
      titulo: 'Otra persona guardó cambios', chico: true,
      html: '<p class="p-sub">Mientras editabas, alguien más guardó la planificación. Tus últimos cambios todavía no se guardaron.</p>' +
        '<p class="p-sub" style="margin-bottom:0"><strong>Ver la versión nueva</strong> carga lo que guardó la otra persona. Si luego quieres recuperar lo tuyo, toca Deshacer.<br><strong>Guardar los míos encima</strong> reemplaza lo que guardó la otra persona.</p>',
      pie: '<button class="btn btn-line" type="button" data-excel><i class="ti ti-download" aria-hidden="true"></i> Bajar los míos en Excel</button>' +
        '<button class="btn btn-line" type="button" data-ver>Ver la versión nueva</button>' +
        '<button class="btn btn-primary" type="button" data-encima>Guardar los míos encima</button>'
    });
    m.el.querySelector('.modal-pie').classList.add('pie-apilado');
    m.$('[data-excel]').addEventListener('click', function () { exportarExcel(); });
    m.$('[data-ver]').addEventListener('click', function () {
      var btn = this;
      C.cargando(btn, true, 'Cargando…');
      S.adaptador.cargar().then(function (r) {
        S.deshacer.push({ datos: C.clonar(S.datos), etiqueta: 'Tus cambios antes de cargar la versión nueva' });
        S.rehacer = [];
        S.datos = r.datos ? C.normalizarDatos(r.datos) : S.datos;
        C.aceptarRemoto(r.version);
        m.cerrar(true);
        pintar();
        C.toast('Se cargó la versión nueva. Para recuperar lo tuyo, toca Deshacer.', 'ok', DESHACER);
      }, function (e) { C.cargando(btn, false); C.toast(mensajeFalla(e), 'error'); });
    });
    m.$('[data-encima]').addEventListener('click', function () {
      var btn = this;
      C.cargando(btn, true, 'Guardando…');
      C.forzarGuardado().then(function () { m.cerrar(true); }, function (e) { C.cargando(btn, false); C.toast(mensajeFalla(e), 'error'); });
    });
  }
  function alFalla(codigo) {
    if (codigo === 'clave') {
      C.confirmar({ titulo: 'Tu clave ya no funciona', texto: 'Tu clave de GitHub venció o fue borrada, así que no podemos guardar. Baja tus cambios en Excel y vuelve a entrar con una clave nueva.', si: 'Bajar en Excel', no: 'Cerrar' })
        .then(function (si) { if (si) exportarExcel(); });
    } else if (codigo === 'permiso') {
      S.puedeEditar = false;
      $('#avisoLectura').hidden = false;
      pintar();
      C.toast('Tu clave no permite guardar. Quedaste en modo de solo lectura.', 'error');
    }
  }

  // Cada 45 segundos (y al volver a la pestaña) revisa si otra persona guardó
  var revisor = null;
  function revisarOtros() {
    if (!S.adaptador || !S.datos && S.modo === 'local' || document.visibilityState !== 'visible') return;
    if (C.hayPendientes() || C.G.bloqueado || $('.modal-fondo')) return;
    S.adaptador.revisar(C.G.version).then(function (r) {
      if (!r.cambio || C.hayPendientes()) return;
      S.datos = C.normalizarDatos(r.datos);
      C.aceptarRemoto(r.version);
      S.deshacer = [];
      S.rehacer = [];
      pintar();
      C.toast('Se cargaron cambios que guardó otra persona.', 'ok');
    }, function () { /* se intentará de nuevo */ });
  }
  function iniciarRevision() {
    clearInterval(revisor);
    revisor = setInterval(revisarOtros, 45000);
  }

  // ── Ficha de actividad ───────────────────────────────────────────────
  function opciones(lista, actual, vacio) {
    var nombres = lista.map(function (x) { return typeof x === 'string' ? x : x.nombre; });
    if (actual && nombres.indexOf(actual) < 0) nombres.push(actual);
    return (vacio !== undefined ? '<option value="">' + esc(vacio) + '</option>' : '') + nombres.map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === actual ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
  }
  function opcionesMeses(sel) {
    return C.MESES.map(function (m, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === sel ? ' selected' : '') + '>' + m + '</option>'; }).join('');
  }
  function campo(id, etiqueta, control, ayuda, ancho) {
    return '<div class="campo' + (ancho ? ' ancho-total' : '') + '"><label class="form-label" for="' + id + '">' + etiqueta + '</label>' + control + (ayuda ? '<div class="ayuda">' + ayuda + '</div>' : '') + '</div>';
  }

  // Editor de "Cuándo": día exacto, solo mes, solo Q o varios meses
  var TIPOS_CUANDO = [['dia', 'Día exacto'], ['mes', 'Solo mes'], ['q', 'Solo Q'], ['rango', 'Varios meses']];
  function htmlCuando(c, anio) {
    var m0 = C.mesesDe(c)[0], fecha = c.tipo === 'dia' ? c.fecha : C.iso(anio, m0, 1);
    var desde = c.tipo === 'rango' ? c.desde : m0, hasta = c.tipo === 'rango' ? c.hasta : Math.min(12, m0 + 2);
    if (hasta <= desde) { desde = Math.min(desde, 11); hasta = desde + 1; }
    return '<fieldset class="cuando ancho-total"><legend class="form-label">Cuándo</legend>' +
      '<div class="seg cuando-seg" role="radiogroup" aria-label="Tipo de fecha">' + TIPOS_CUANDO.map(function (t) {
        return '<button type="button" role="radio" data-tc="' + t[0] + '" class="' + (c.tipo === t[0] ? 'on' : '') + '" aria-checked="' + (c.tipo === t[0]) + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="cuando-p" data-p="dia"' + (c.tipo !== 'dia' ? ' hidden' : '') + '>' +
        campo('c-fecha', 'Fecha', '<input class="form-input" type="date" id="c-fecha" min="' + anio + '-01-01" max="' + anio + '-12-31" value="' + fecha + '">') +
        '<div class="cuando-info" id="c-info" aria-live="polite"></div></div>' +
      '<div class="cuando-p" data-p="mes"' + (c.tipo !== 'mes' ? ' hidden' : '') + '>' +
        campo('c-mes', 'Mes', '<select class="form-select" id="c-mes">' + opcionesMeses(m0) + '</select>', 'El día queda por definir.') + '</div>' +
      '<div class="cuando-p" data-p="q"' + (c.tipo !== 'q' ? ' hidden' : '') + '>' +
        campo('c-q', 'Trimestre', '<select class="form-select" id="c-q">' + [1, 2, 3, 4].map(function (q) {
          return '<option value="' + q + '"' + (q === C.qDeMes(m0) ? ' selected' : '') + '>Q' + q + ' (' + C.MESES[q * 3 - 3].toLowerCase() + ' a ' + C.MESES[q * 3 - 1].toLowerCase() + ')</option>';
        }).join('') + '</select>', 'El mes y el día quedan por definir.') + '</div>' +
      '<div class="cuando-p" data-p="rango"' + (c.tipo !== 'rango' ? ' hidden' : '') + '><div class="fila-2">' +
        campo('c-desde', 'Desde', '<select class="form-select" id="c-desde">' + opcionesMeses(desde) + '</select>') +
        campo('c-hasta', 'Hasta', '<select class="form-select" id="c-hasta">' + opcionesMeses(hasta) + '</select>') + '</div></div>' +
    '</fieldset>';
  }
  function enlazarCuando(m) {
    var info = m.$('#c-info'), fecha = m.$('#c-fecha');
    function mostrarInfo() {
      var v = fecha.value, f = C.leerIso(v);
      if (!f) { info.innerHTML = ''; return; }
      var av = C.avisoDia(v);
      info.innerHTML = '<span>' + esc(C.mayus(C.textoDia(v))) + '</span>' + (av ? '<span class="cuando-aviso"><i class="ti ti-alert-triangle" aria-hidden="true"></i> ' + esc(av.texto) + '</span>' : '');
    }
    fecha.addEventListener('input', mostrarInfo);
    fecha.addEventListener('change', mostrarInfo);
    mostrarInfo();
    m.$$('[data-tc]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-tc');
        m.$$('[data-tc]').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        m.$$('.cuando-p').forEach(function (p) { p.hidden = p.getAttribute('data-p') !== t; });
      });
    });
  }
  function leerCuando(m, anio) {
    var b = m.$('[data-tc].on'), t = b ? b.getAttribute('data-tc') : 'mes';
    if (t === 'dia') {
      var v = m.$('#c-fecha').value, f = C.leerIso(v);
      if (!f || f.a !== anio) return { error: 'Elige una fecha de ' + anio + '.', campo: m.$('#c-fecha') };
      return { cuando: { tipo: 'dia', fecha: v } };
    }
    if (t === 'mes') return { cuando: { tipo: 'mes', mes: +m.$('#c-mes').value } };
    if (t === 'q') return { cuando: { tipo: 'q', q: +m.$('#c-q').value } };
    var d = +m.$('#c-desde').value, h = +m.$('#c-hasta').value;
    if (h <= d) return { error: '"Hasta" debe ser un mes después de "Desde". Si es un solo mes, elige Solo mes.', campo: m.$('#c-hasta') };
    return { cuando: { tipo: 'rango', desde: d, hasta: h } };
  }

  function nuevaActividad(preset) {
    var L = S.datos.listas;
    // Si hay filtros en la leyenda, propone una línea y una modalidad que se vean, para que la nueva no desaparezca al guardar
    var linea = L.lineas.filter(function (l) { return !S.filtros.lineas[l.nombre]; })[0] || L.lineas[0];
    var modalidad = L.modalidades.filter(function (x) { return !S.filtros.modalidades[x.nombre]; })[0] || L.modalidades[0];
    var a = {
      id: C.uid(), titulo: '', linea: linea.nombre, tipo: '', modalidad: modalidad.nombre,
      cuando: { tipo: 'mes', mes: S.vista === 'tablero' && S.ancho < 700 ? S.qMovil * 3 - 2 : 1 },
      publico: '', lugar: '', costo: '', estado: L.estados[0].nombre, area: '', persona: '', notas: '', orden: 9999
    };
    if (preset) for (var k in preset) if (Object.prototype.hasOwnProperty.call(preset, k)) a[k] = preset[k];
    return a;
  }

  function abrirFicha(id, preset) {
    if (!S.datos) return;
    var nuevo = !id, original = nuevo ? null : buscar(id);
    if (!nuevo && !original) return;
    var a = nuevo ? nuevaActividad(preset) : C.clonar(original);
    var ed = S.puedeEditar, L = S.datos.listas, anio = S.datos.anio;
    var html = '<form id="formFicha" novalidate><fieldset class="ficha"' + (ed ? '' : ' disabled') + '><legend class="sr">Datos de la actividad</legend>' +
      '<div class="form-grid ficha-grid">' +
      campo('f-titulo', 'Actividad específica', '<input class="form-input" id="f-titulo" maxlength="200" value="' + esc(a.titulo) + '" placeholder="Ej.: Rumbo hacia tu futuro"' + (nuevo ? ' autofocus' : '') + '>', '', true) +
      campo('f-linea', 'Línea del planning', '<select class="form-select" id="f-linea">' + opciones(L.lineas, a.linea) + '</select>') +
      campo('f-tipo', 'Tipo de actividad', '<input class="form-input" id="f-tipo" list="dl-tipos-ficha" maxlength="120" value="' + esc(a.tipo) + '" placeholder="Elige o escribe uno nuevo">') +
      campo('f-modalidad', 'Modalidad', '<select class="form-select" id="f-modalidad">' + opciones(L.modalidades, a.modalidad) + '</select>') +
      campo('f-estado', 'Estado', '<select class="form-select" id="f-estado">' + opciones(L.estados, a.estado) + '</select>') +
      htmlCuando(a.cuando, anio) +
      campo('f-publico', 'Público objetivo', '<input class="form-input" id="f-publico" maxlength="200" value="' + esc(a.publico) + '">') +
      campo('f-lugar', 'Lugar o sede', '<input class="form-input" id="f-lugar" maxlength="200" value="' + esc(a.lugar) + '" placeholder="Ej.: Zoom o Colegio por definir">') +
      campo('f-costo', 'Costo', '<select class="form-select" id="f-costo">' + opciones(L.costos, a.costo, 'Sin definir') + '</select>') +
      campo('f-area', 'Área responsable', '<select class="form-select" id="f-area">' + opciones(L.areas, a.area, 'Sin área') + '</select>') +
      campo('f-persona', 'Persona responsable', '<input class="form-input" id="f-persona" maxlength="120" value="' + esc(a.persona) + '">') +
      campo('f-notas', 'Notas', '<textarea class="form-textarea" id="f-notas" rows="3" maxlength="3000">' + esc(a.notas) + '</textarea>', 'No escribas datos personales: la planificación se guarda en GitHub.', true) +
      '</div></fieldset>' +
      '<datalist id="dl-tipos-ficha">' + L.tipos.map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist></form>';
    var pie;
    if (!ed) pie = '<button class="btn btn-primary" type="button" data-cerrar>Cerrar</button>';
    else if (nuevo) pie = '<button class="btn btn-line" type="button" data-cerrar>Cancelar</button><button class="btn btn-primary" type="button" data-guardar>Agregar actividad</button>';
    else pie = '<button class="link-btn en-linea rojo pie-izq" type="button" data-eliminar><i class="ti ti-trash" aria-hidden="true"></i> Eliminar</button>' +
      '<button class="btn btn-line" type="button" data-duplicar><i class="ti ti-copy" aria-hidden="true"></i> Duplicar</button>' +
      '<button class="btn btn-line" type="button" data-cerrar>Cancelar</button><button class="btn btn-primary" type="button" data-guardar>Guardar cambios</button>';

    var inicial = '', listo = false;
    var m = C.modal({
      titulo: nuevo ? 'Nueva actividad' : (ed ? 'Editar actividad' : 'Actividad'),
      html: html, pie: pie,
      antesDeCerrar: function () {
        if (listo || !ed || foto() === inicial) return true;
        C.confirmar({ titulo: 'Tienes cambios sin guardar', texto: '¿Cerrar la ficha sin guardar?', si: 'Cerrar sin guardar', no: 'Seguir editando', peligro: true })
          .then(function (si) { if (si) { listo = true; m.cerrar(true); } });
        return false;
      }
    });
    function foto() {
      return m.$$('input, select, textarea').map(function (x) { return x.value; }).join('|') + '|' + ((m.$('[data-tc].on') || {}).textContent || '');
    }
    enlazarCuando(m);
    inicial = foto();
    m.$('#formFicha').addEventListener('submit', function (e) { e.preventDefault(); if (ed) guardarFicha(); });
    m.$$('[data-cerrar]').forEach(function (b) { b.addEventListener('click', function () { m.cerrar(); }); });
    if (!ed) return;

    function guardarFicha() {
      var titulo = m.$('#f-titulo').value.replace(/\s+/g, ' ').trim();
      if (!titulo) {
        m.$('#f-titulo').classList.add('invalido');
        m.$('#f-titulo').focus();
        C.toast('Escribe el nombre de la actividad.', 'error');
        return;
      }
      var c = leerCuando(m, anio);
      if (c.error) { c.campo.classList.add('invalido'); c.campo.focus(); C.toast(c.error, 'error'); return; }
      var datos = {
        titulo: titulo, linea: m.$('#f-linea').value, tipo: m.$('#f-tipo').value.replace(/\s+/g, ' ').trim(),
        modalidad: m.$('#f-modalidad').value, estado: m.$('#f-estado').value, cuando: c.cuando,
        publico: m.$('#f-publico').value.trim(), lugar: m.$('#f-lugar').value.trim(), costo: m.$('#f-costo').value,
        area: m.$('#f-area').value, persona: m.$('#f-persona').value.trim(), notas: m.$('#f-notas').value.trim()
      };
      var aviso = c.cuando.tipo === 'dia' ? C.avisoDia(c.cuando.fecha) : null;
      var hubo = cambiar((nuevo ? 'Agrega «' : 'Edita «') + titulo + '»', function (d) {
        if (nuevo) { a.orden = 9999; for (var k in datos) a[k] = datos[k]; d.actividades.push(a); }
        else { var x = buscarEn(d, id); for (var k2 in datos) x[k2] = datos[k2]; }
      });
      listo = true;
      m.cerrar(true);
      if (hubo) C.toast((nuevo ? 'Se agregó «' : 'Se guardó «') + titulo + '».' + (aviso ? ' ' + aviso.texto : ''), aviso ? 'aviso' : 'ok', DESHACER);
    }
    m.$('[data-guardar]').addEventListener('click', guardarFicha);
    m.$$('.ficha input, .ficha select, .ficha textarea').forEach(function (x) { x.addEventListener('input', function () { x.classList.remove('invalido'); }); });
    if (!nuevo) {
      m.$('[data-eliminar]').addEventListener('click', function () { eliminar(id, function () { listo = true; m.cerrar(true); }); });
      m.$('[data-duplicar]').addEventListener('click', function () {
        if (foto() !== inicial) { C.toast('Guarda o cancela tus cambios antes de duplicar.', 'error'); return; }
        listo = true;
        m.cerrar(true);
        duplicar(id, true);
      });
    }
  }

  // Cambiar solo la fecha (celda Fecha de la tabla)
  function editarCuando(id) {
    var a = buscar(id);
    if (!a || !S.puedeEditar) return;
    var anio = S.datos.anio;
    var m = C.modal({
      titulo: 'Cuándo: ' + a.titulo, chico: true,
      html: '<form id="formCuando" novalidate>' + htmlCuando(a.cuando, anio) + '</form>',
      pie: '<button class="btn btn-line" type="button" data-cerrar>Cancelar</button><button class="btn btn-primary" type="button" data-guardar>Guardar fecha</button>'
    });
    enlazarCuando(m);
    function guardar() {
      var c = leerCuando(m, anio);
      if (c.error) { c.campo.classList.add('invalido'); c.campo.focus(); C.toast(c.error, 'error'); return; }
      var titulo = a.titulo, av = c.cuando.tipo === 'dia' ? C.avisoDia(c.cuando.fecha) : null;
      m.cerrar(true);
      if (cambiar('Mueve «' + titulo + '» ' + C.textoDestino(c.cuando), function (d) { buscarEn(d, id).cuando = c.cuando; })) {
        C.toast('«' + titulo + '» pasó ' + C.textoDestino(c.cuando) + '.' + (av ? ' ' + av.texto : ''), av ? 'aviso' : 'ok', DESHACER);
      }
    }
    m.$('[data-cerrar]').addEventListener('click', function () { m.cerrar(); });
    m.$('[data-guardar]').addEventListener('click', guardar);
    m.$('#formCuando').addEventListener('submit', function (e) { e.preventDefault(); guardar(); });
  }

  // ── Mover a… (celular, teclado o quien no quiera arrastrar) ──────────
  function abrirMover(id) {
    var a = buscar(id);
    if (!a || !S.puedeEditar) return;
    var zona = C.vistas.zonaDe(a), rango = a.cuando.tipo === 'rango';
    var html = '<p class="p-sub">Ahora: <strong>' + esc(C.textoCuando(a.cuando)) + '</strong>.' +
      (rango ? ' Elige el mes en que empieza la franja.' : a.cuando.tipo === 'dia' ? ' Se mantiene el número de día.' : '') + '</p><div class="mv">';
    for (var q = 1; q <= 4; q++) {
      html += '<div class="mv-q"><div class="mv-t">Q' + q + '</div><div class="mv-l">';
      for (var mes = q * 3 - 2; mes <= q * 3; mes++) {
        var actual = zona.tipo === 'mes' && zona.valor === mes;
        html += '<button type="button" class="mv-b' + (actual ? ' actual' : '') + '" data-mv-mes="' + mes + '"' + (actual ? ' aria-current="true"' : '') + '>' + C.MESES[mes - 1] + '</button>';
      }
      var actualQ = zona.tipo === 'q' && zona.valor === q;
      html += '<button type="button" class="mv-b sin' + (actualQ ? ' actual' : '') + '" data-mv-q="' + q + '"' + (actualQ ? ' aria-current="true"' : '') + '>Sin mes</button></div></div>';
    }
    html += '</div><button class="link-btn en-linea" type="button" data-exacta><i class="ti ti-calendar" aria-hidden="true"></i> Elegir otra fecha exacta</button>';
    var m = C.modal({ titulo: 'Mover: ' + a.titulo, chico: true, html: html });
    function ir(z) {
      m.cerrar(true);
      soltar(id, z, Infinity, null);
      setTimeout(function () { var b = $('[data-mover="' + id + '"]') || $('[data-abrir="' + id + '"]'); if (b) b.focus({ preventScroll: true }); }, 30);
    }
    m.$$('[data-mv-mes]').forEach(function (b) { b.addEventListener('click', function () { ir({ tipo: 'mes', valor: +b.getAttribute('data-mv-mes') }); }); });
    m.$$('[data-mv-q]').forEach(function (b) { b.addEventListener('click', function () { ir({ tipo: 'q', valor: +b.getAttribute('data-mv-q') }); }); });
    m.$('[data-exacta]').addEventListener('click', function () { m.cerrar(true); editarCuando(id); });
  }

  // ── Metas ────────────────────────────────────────────────────────────
  function abrirMetas() {
    if (!S.puedeEditar) return;
    var M = C.clonar(S.datos.metas), L = S.datos.listas;
    function filaFin(f, i) {
      return '<div class="fila-fin" data-i="' + i + '">' +
        '<div class="campo"><label class="form-label" for="mf-t' + i + '">Tipo de actividad</label><input class="form-input" id="mf-t' + i + '" list="dl-tipos-metas" value="' + esc(f.tipo) + '"></div>' +
        '<div class="campo"><label class="form-label" for="mf-m' + i + '">Meta del año</label><input class="form-input" id="mf-m' + i + '" type="number" inputmode="numeric" min="0" max="999" value="' + f.meta + '"></div>' +
        '<button class="btn-ico rojo" type="button" data-quitar="' + i + '" aria-label="Quitar ' + esc(f.tipo || 'esta meta') + '" title="Quitar"><i class="ti ti-trash" aria-hidden="true"></i></button></div>';
    }
    function htmlMetas() {
      var h = '<p class="p-sub">Presenciales y virtuales cuentan solo las líneas marcadas "Cuenta en metas" en Listas. No cuentan las canceladas ni las franjas de varios meses.</p>' +
        '<div class="metas-q">';
      for (var q = 1; q <= 4; q++) {
        h += '<div class="metas-q-c"><div class="mv-t">Q' + q + '</div>' +
          '<div class="campo"><label class="form-label" for="mp' + q + '">Presenciales</label><input class="form-input" id="mp' + q + '" type="number" inputmode="numeric" min="0" max="99" value="' + M.presenciales[q - 1] + '"></div>' +
          '<div class="campo"><label class="form-label" for="mv' + q + '">Virtuales</label><input class="form-input" id="mv' + q + '" type="number" inputmode="numeric" min="0" max="99" value="' + M.virtuales[q - 1] + '"></div></div>';
      }
      h += '</div><h3 class="sub-t">Financiamiento del año</h3><p class="p-sub">Cuenta las actividades de cada tipo, en todo el año.</p><div id="listaFin">' +
        M.financiamiento.map(filaFin).join('') + '</div>' +
        '<button class="btn btn-line btn-sm" type="button" id="btnMasFin"><i class="ti ti-plus" aria-hidden="true"></i> Agregar meta</button>' +
        '<datalist id="dl-tipos-metas">' + L.tipos.map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist>';
      return h;
    }
    var m = C.modal({
      titulo: 'Metas ' + S.datos.anio, html: htmlMetas(),
      pie: '<button class="btn btn-line" type="button" data-cerrar>Cancelar</button><button class="btn btn-primary" type="button" data-guardar>Guardar metas</button>'
    });
    function leerFin() {
      return m.$$('.fila-fin').map(function (f) {
        var i = f.getAttribute('data-i');
        return { tipo: m.$('#mf-t' + i).value.replace(/\s+/g, ' ').trim(), meta: Math.max(0, Math.min(999, parseInt(m.$('#mf-m' + i).value, 10) || 0)) };
      });
    }
    function repintarFin(lista) {
      m.$('#listaFin').innerHTML = lista.map(filaFin).join('');
    }
    m.$('#listaFin').addEventListener('click', function (e) {
      var b = e.target.closest('[data-quitar]');
      if (!b) return;
      var lista = leerFin();
      lista.splice(+b.getAttribute('data-quitar'), 1);
      repintarFin(lista);
    });
    m.$('#btnMasFin').addEventListener('click', function () {
      var lista = leerFin();
      lista.push({ tipo: '', meta: 1 });
      repintarFin(lista);
      var ult = m.$$('.fila-fin input[list]').pop();
      if (ult) ult.focus();
    });
    m.$('[data-cerrar]').addEventListener('click', function () { m.cerrar(); });
    m.$('[data-guardar]').addEventListener('click', function () {
      var nuevas = { presenciales: [], virtuales: [], financiamiento: leerFin().filter(function (f) { return f.tipo; }) };
      for (var q = 1; q <= 4; q++) {
        nuevas.presenciales.push(Math.max(0, Math.min(99, parseInt(m.$('#mp' + q).value, 10) || 0)));
        nuevas.virtuales.push(Math.max(0, Math.min(99, parseInt(m.$('#mv' + q).value, 10) || 0)));
      }
      m.cerrar(true);
      if (cambiar('Cambia las metas', function (d) { d.metas = nuevas; })) C.toast('Metas guardadas.', 'ok', DESHACER);
    });
  }

  // ── Listas (líneas, modalidades, tipos, estados, costos y áreas) ─────
  var SECCIONES = [
    ['lineas', 'Líneas', true], ['modalidades', 'Modalidades', true], ['tipos', 'Tipos', false],
    ['estados', 'Estados', true], ['costos', 'Costos', false], ['areas', 'Áreas', false]
  ];
  var CAMPO_LISTA = { lineas: 'linea', modalidades: 'modalidad', tipos: 'tipo', estados: 'estado', costos: 'costo', areas: 'area' };

  function abrirListas() {
    if (!S.puedeEditar) return;
    // Copia de trabajo: cada elemento recuerda su nombre original para aplicar los cambios de nombre
    var W = {}, activa = 'lineas';
    SECCIONES.forEach(function (s) {
      W[s[0]] = S.datos.listas[s[0]].map(function (x) {
        var o = typeof x === 'string' ? { nombre: x } : C.clonar(x);
        o._orig = o.nombre;
        return o;
      });
    });
    function usos(seccion, nombre) {
      if (!nombre) return 0;
      var c = CAMPO_LISTA[seccion];
      return S.datos.actividades.filter(function (a) { return a[c] === nombre; }).length;
    }
    function opcionesColor(actual) {
      return Object.keys(C.PALETA).map(function (k) { return '<option value="' + k + '"' + (k === actual ? ' selected' : '') + '>' + C.PALETA[k] + '</option>'; }).join('');
    }
    function opcionesIcono(actual) {
      return Object.keys(C.ICONOS).map(function (k) { return '<option value="' + k + '"' + (k === actual ? ' selected' : '') + '>' + C.ICONOS[k] + '</option>'; }).join('');
    }
    function htmlSeccion() {
      var lista = W[activa], conColor = activa === 'lineas' || activa === 'estados';
      var ayuda = {
        lineas: 'El color se usa en el tablero y la línea de tiempo. "Cuenta en metas" suma sus actividades a las metas de presenciales y virtuales.',
        modalidades: 'El ícono aparece en cada tarjeta.',
        tipos: 'También puedes crear un tipo nuevo escribiéndolo en la ficha de una actividad.',
        estados: 'Las actividades con un estado que empieza con "Cancelada" no cuentan para las metas.',
        costos: 'Opciones para la columna Costo.',
        areas: 'Áreas del equipo que pueden ser responsables.'
      }[activa];
      return '<p class="p-sub">' + ayuda + ' Si cambias un nombre, se actualiza en todas las actividades.</p>' +
        '<div class="ls-lista">' + lista.map(function (x, i) {
          var n = usos(activa, x._orig);
          return '<div class="ls-fila' + (conColor ? ' c-' + x.color : '') + '">' +
            (conColor ? '<span class="lt-punto" aria-hidden="true"></span>' : activa === 'modalidades' ? '<i class="ti ti-' + x.icono + ' ls-ico" aria-hidden="true"></i>' : '') +
            '<label class="sr" for="ls-n' + i + '">Nombre</label><input class="form-input ls-nombre" id="ls-n' + i + '" data-i="' + i + '" value="' + esc(x.nombre) + '" maxlength="120" placeholder="Nombre">' +
            (conColor ? '<label class="sr" for="ls-c' + i + '">Color</label><select class="form-select ls-sel" id="ls-c' + i + '" data-color="' + i + '">' + opcionesColor(x.color) + '</select>' : '') +
            (activa === 'modalidades' ? '<label class="sr" for="ls-i' + i + '">Ícono</label><select class="form-select ls-sel" id="ls-i' + i + '" data-icono="' + i + '">' + opcionesIcono(x.icono) + '</select>' : '') +
            (activa === 'lineas' ? '<label class="check ls-metas"><input type="checkbox" data-metas="' + i + '"' + (x.metas ? ' checked' : '') + '> Cuenta en metas</label>' : '') +
            '<span class="ls-usos">' + (n ? n + (n === 1 ? ' uso' : ' usos') : 'Sin uso') + '</span>' +
            '<span class="ls-acc">' +
              '<button class="btn-ico" type="button" data-subir="' + i + '" aria-label="Subir ' + esc(x.nombre) + '"' + (i === 0 ? ' disabled' : '') + '><i class="ti ti-chevron-up" aria-hidden="true"></i></button>' +
              '<button class="btn-ico" type="button" data-bajar="' + i + '" aria-label="Bajar ' + esc(x.nombre) + '"' + (i === lista.length - 1 ? ' disabled' : '') + '><i class="ti ti-chevron-down" aria-hidden="true"></i></button>' +
              '<button class="btn-ico rojo" type="button" data-borrar="' + i + '" aria-label="Borrar ' + esc(x.nombre) + '"' + (n ? ' disabled title="La usan ' + n + ' actividades. Cámbiales el valor antes de borrarla."' : ' title="Borrar"') + '><i class="ti ti-trash" aria-hidden="true"></i></button>' +
            '</span></div>';
        }).join('') + '</div>' +
        '<button class="btn btn-line btn-sm" type="button" id="btnAgregarLs"><i class="ti ti-plus" aria-hidden="true"></i> Agregar</button>';
    }
    var m = C.modal({
      titulo: 'Listas', ancho: true,
      html: '<div class="seg ls-tabs" role="tablist" aria-label="Lista que editas">' + SECCIONES.map(function (s) {
        return '<button type="button" role="tab" data-sec="' + s[0] + '" class="' + (s[0] === activa ? 'on' : '') + '" aria-selected="' + (s[0] === activa) + '">' + s[1] + '</button>';
      }).join('') + '</div><div id="lsCuerpo"></div>',
      pie: '<button class="btn btn-line" type="button" data-cerrar>Cancelar</button><button class="btn btn-primary" type="button" data-guardar>Guardar listas</button>'
    });
    function repintar() { m.$('#lsCuerpo').innerHTML = htmlSeccion(); }
    repintar();
    m.$$('[data-sec]').forEach(function (b) {
      b.addEventListener('click', function () {
        activa = b.getAttribute('data-sec');
        m.$$('[data-sec]').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
        repintar();
      });
    });
    var cuerpo = m.$('#lsCuerpo');
    cuerpo.addEventListener('input', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-i')) W[activa][+t.getAttribute('data-i')].nombre = t.value;
    });
    cuerpo.addEventListener('change', function (e) {
      var t = e.target, lista = W[activa];
      if (t.hasAttribute('data-color')) { lista[+t.getAttribute('data-color')].color = t.value; repintar(); }
      if (t.hasAttribute('data-icono')) { lista[+t.getAttribute('data-icono')].icono = t.value; repintar(); }
      if (t.hasAttribute('data-metas')) lista[+t.getAttribute('data-metas')].metas = t.checked;
    });
    cuerpo.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      var lista = W[activa], i;
      if (b.hasAttribute('data-subir')) { i = +b.getAttribute('data-subir'); lista.splice(i - 1, 0, lista.splice(i, 1)[0]); repintar(); }
      else if (b.hasAttribute('data-bajar')) { i = +b.getAttribute('data-bajar'); lista.splice(i + 1, 0, lista.splice(i, 1)[0]); repintar(); }
      else if (b.hasAttribute('data-borrar')) { lista.splice(+b.getAttribute('data-borrar'), 1); repintar(); }
      else if (b.id === 'btnAgregarLs') {
        lista.push(activa === 'lineas' ? { nombre: '', color: 'gris', metas: false, _orig: null }
          : activa === 'modalidades' ? { nombre: '', icono: 'point', _orig: null }
          : activa === 'estados' ? { nombre: '', color: 'gris', _orig: null } : { nombre: '', _orig: null });
        repintar();
        var ins = m.$$('.ls-nombre');
        ins[ins.length - 1].focus();
      }
    });
    m.$('[data-cerrar]').addEventListener('click', function () { m.cerrar(); });
    m.$('[data-guardar]').addEventListener('click', function () {
      // Validar: nombres no vacíos ni repetidos, y que lo usado no desaparezca
      for (var s = 0; s < SECCIONES.length; s++) {
        var k = SECCIONES[s][0], vistos = {}, lista = W[k];
        lista = W[k] = lista.filter(function (x) { return x.nombre.trim() || x._orig; });
        for (var i = 0; i < lista.length; i++) {
          var n = lista[i].nombre.replace(/\s+/g, ' ').trim();
          lista[i].nombre = n;
          if (!n) { C.toast('En ' + SECCIONES[s][1] + ' hay un nombre vacío. Escríbelo o bórralo.', 'error'); return; }
          if (vistos[C.normal(n)]) { C.toast('En ' + SECCIONES[s][1] + ' se repite "' + n + '". Usa nombres distintos.', 'error'); return; }
          vistos[C.normal(n)] = 1;
        }
        if (k !== 'tipos' && k !== 'costos' && k !== 'areas' && !lista.length) { C.toast('Debe quedar al menos una opción en ' + SECCIONES[s][1] + '.', 'error'); return; }
      }
      var cambios = [];
      SECCIONES.forEach(function (sec) {
        W[sec[0]].forEach(function (x) { if (x._orig && x._orig !== x.nombre) cambios.push([sec[0], x._orig, x.nombre]); });
      });
      m.cerrar(true);
      var hubo = cambiar('Cambia las listas', function (d) {
        cambios.forEach(function (c) {
          var campo = CAMPO_LISTA[c[0]];
          d.actividades.forEach(function (a) { if (a[campo] === c[1]) a[campo] = c[2]; });
          if (c[0] === 'tipos') d.metas.financiamiento.forEach(function (f) { if (f.tipo === c[1]) f.tipo = c[2]; });
          if (c[0] === 'lineas' && S.filtros.lineas[c[1]]) { delete S.filtros.lineas[c[1]]; S.filtros.lineas[c[2]] = true; }
          if (c[0] === 'modalidades' && S.filtros.modalidades[c[1]]) { delete S.filtros.modalidades[c[1]]; S.filtros.modalidades[c[2]] = true; }
        });
        SECCIONES.forEach(function (sec) {
          var k = sec[0];
          d.listas[k] = W[k].map(function (x) {
            if (k === 'lineas') return { nombre: x.nombre, color: x.color, metas: !!x.metas };
            if (k === 'modalidades') return { nombre: x.nombre, icono: x.icono };
            if (k === 'estados') return { nombre: x.nombre, color: x.color };
            return x.nombre;
          });
        });
      });
      if (hubo) C.toast('Listas guardadas.', 'ok', DESHACER);
    });
  }

  // ── Historial de versiones ───────────────────────────────────────────
  function fechaHora(texto) {
    var d = new Date(texto);
    if (isNaN(d)) return '';
    var p = {};
    new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true })
      .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p.weekday + ' ' + p.day + ' de ' + p.month + ', ' + p.hour + ':' + p.minute + ' ' + String(p.dayPeriod || '').replace(/\s+/g, ' ');
  }
  function haceCuanto(ms) {
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'Hace un momento';
    var min = Math.round(s / 60);
    if (min < 60) return 'Hace ' + min + (min === 1 ? ' minuto' : ' minutos');
    var h = Math.round(min / 60);
    return 'Hace ' + h + (h === 1 ? ' hora' : ' horas');
  }
  function abrirHistorial() {
    var sesion = S.sesion.slice(0, 20);
    var html = '<h3 class="sub-t">En esta sesión</h3>' + (sesion.length
      ? '<ul class="hist-l">' + sesion.map(function (x) { return '<li><span class="hist-cuando">' + haceCuanto(x.hora) + '</span><span>' + esc(x.etiqueta) + '</span></li>'; }).join('') + '</ul>'
      : '<p class="p-sub">Aún no hiciste cambios.</p>') +
      '<h3 class="sub-t">Versiones guardadas</h3>' +
      '<p class="p-sub">Cada guardado queda como una versión. Si restauras una, se carga como un cambio nuevo y puedes deshacerlo.</p>' +
      '<div id="histVersiones"><div class="cargando">Cargando…</div></div>' +
      (S.adaptador.enlaceHistorial ? '<a class="link-btn en-linea" href="' + esc(S.adaptador.enlaceHistorial) + '" target="_blank" rel="noopener noreferrer"><i class="ti ti-brand-github" aria-hidden="true"></i> Ver todas las versiones en GitHub</a>' : '');
    var m = C.modal({ titulo: 'Historial de versiones', html: html });
    S.adaptador.versiones().then(function (vs) {
      var cont = m.$('#histVersiones');
      if (!cont) return;
      if (!vs.length) { cont.innerHTML = '<p class="p-sub">Todavía no hay versiones guardadas.</p>'; return; }
      cont.innerHTML = '<ul class="hist-l">' + vs.map(function (v, i) {
        return '<li><span class="hist-cuando">' + esc(C.mayus(fechaHora(v.fecha))) + (v.autor ? '<br>' + esc(v.autor) : '') + '</span>' +
          '<span class="hist-msj">' + esc(String(v.mensaje || '').replace(/^Planificación \d{4}: /, '')) + '</span>' +
          (i === 0 ? '<span class="chip chip-verde">Actual</span>' : S.puedeEditar ? '<button class="btn btn-line btn-sm" type="button" data-restaurar="' + esc(v.id) + '" data-fecha="' + esc(fechaHora(v.fecha)) + '">Restaurar</button>' : '') +
        '</li>';
      }).join('') + '</ul>';
      C.$$('[data-restaurar]', cont).forEach(function (b) {
        b.addEventListener('click', function () {
          var fecha = b.getAttribute('data-fecha');
          C.cargando(b, true, 'Cargando…');
          S.adaptador.leerVersion(b.getAttribute('data-restaurar')).then(function (datos) {
            m.cerrar(true);
            if (cambiar('Restaura la versión del ' + fecha, function () { return C.normalizarDatos(datos); })) {
              C.toast('Se restauró la versión del ' + fecha + '.', 'ok', DESHACER);
            } else C.toast('Esa versión es igual a la actual.', 'ok');
          }, function (e) { C.cargando(b, false); C.toast(mensajeFalla(e), 'error'); });
        });
      });
    }, function (e) {
      var cont = m.$('#histVersiones');
      if (cont) cont.innerHTML = '<div class="alert alert-r"><i class="ti ti-alert-circle" aria-hidden="true"></i><div>' + esc(mensajeFalla(e)) + '</div></div>';
    });
  }

  // ── Excel ────────────────────────────────────────────────────────────
  var CABECERA = ['N.°', 'Trimestre', 'Mes', 'Fecha', 'Día', 'Línea del planning', 'Modalidad', 'Tipo de actividad', 'Actividad específica',
    'Público objetivo', 'Lugar o sede', 'Costo', 'Estado', 'Área', 'Persona', 'Notas', 'Cuándo (no borrar)'];
  var cargaExcel = null;
  function cargarExcel() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (cargaExcel) return cargaExcel;
    cargaExcel = new Promise(function (resolver, rechazar) {
      var s = document.createElement('script');
      s.src = EXCEL.src;
      s.integrity = EXCEL.integridad;
      s.crossOrigin = 'anonymous';
      s.onload = function () { resolver(window.XLSX); };
      s.onerror = function () { cargaExcel = null; rechazar(new Error('No pudimos cargar la herramienta de Excel. Revisa tu conexión e intenta de nuevo.')); };
      document.head.appendChild(s);
    });
    return cargaExcel;
  }
  function codigoCuando(c) {
    if (c.tipo === 'dia') return 'dia:' + c.fecha;
    if (c.tipo === 'mes') return 'mes:' + c.mes;
    if (c.tipo === 'q') return 'q:' + c.q;
    return 'rango:' + c.desde + '-' + c.hasta;
  }
  function hoyLima() {
    var p = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }
  function exportarExcel() {
    if (!S.datos) return;
    C.toast('Preparando el Excel…');
    cargarExcel().then(function (X) {
      var d = S.datos, filas = [CABECERA];
      C.ordenar(d.actividades).forEach(function (a, i) {
        var c = a.cuando, f = c.tipo === 'dia' ? C.leerIso(c.fecha) : null;
        filas.push([i + 1, C.textoQ(c), C.textoMes(c), f ? new Date(f.a, f.m - 1, f.d) : C.fechaTabla(c), C.textoDiaSemana(c),
          a.linea, a.modalidad, a.tipo, a.titulo, a.publico, a.lugar, a.costo, a.estado, a.area, a.persona, a.notas, codigoCuando(c)]);
      });
      var hoja = X.utils.aoa_to_sheet(filas, { cellDates: true, dateNF: 'dd/mm/yyyy' });
      hoja['!cols'] = [5, 10, 12, 12, 11, 20, 12, 24, 38, 30, 28, 10, 16, 24, 18, 50, 16].map(function (w) { return { wch: w }; });
      var L = d.listas, largo = Math.max(L.lineas.length, L.modalidades.length, L.tipos.length, L.estados.length, L.costos.length, L.areas.length);
      var listas = [['Línea del planning', 'Modalidad', 'Tipo de actividad', 'Estado', 'Costo', 'Área']];
      for (var i = 0; i < largo; i++) {
        listas.push([L.lineas[i] ? L.lineas[i].nombre : '', L.modalidades[i] ? L.modalidades[i].nombre : '', L.tipos[i] || '',
          L.estados[i] ? L.estados[i].nombre : '', L.costos[i] || '', L.areas[i] || '']);
      }
      var hojaL = X.utils.aoa_to_sheet(listas);
      hojaL['!cols'] = [22, 14, 28, 28, 12, 28].map(function (w) { return { wch: w }; });
      var libro = X.utils.book_new();
      X.utils.book_append_sheet(libro, hoja, 'Actividades ' + d.anio);
      X.utils.book_append_sheet(libro, hojaL, 'Listas');
      X.writeFile(libro, 'Planificacion RUMBO ' + d.anio + ' (' + hoyLima() + ').xlsx', { compression: true });
    }).catch(function (e) { C.toast(e.message || 'No pudimos crear el Excel.', 'error'); });
  }

  var ALIAS = {
    titulo: ['actividad especifica', 'charla especifica', 'actividad', 'nombre'],
    tipo: ['tipo de actividad', 'tipo de charla', 'tipo'],
    linea: ['linea del planning', 'linea'],
    modalidad: ['modalidad'],
    publico: ['publico objetivo', 'publico'],
    lugar: ['lugar o sede', 'lugar', 'sede'],
    costo: ['costo'],
    estado: ['estado'],
    area: ['area', 'area responsable'],
    persona: ['persona', 'responsable', 'persona responsable'],
    notas: ['notas', 'nota'],
    codigo: ['cuando (no borrar)', 'cuando'],
    fecha: ['fecha', 'periodo o fecha'],
    mes: ['mes'],
    trimestre: ['trimestre']
  };
  function interpretarFilas(filas, X, anio) {
    var cab = -1, col = {}, avisos = [];
    for (var r = 0; r < Math.min(filas.length, 30) && cab < 0; r++) {
      var normal = filas[r].map(C.normal);
      if (normal.indexOf('modalidad') >= 0 && (normal.indexOf('linea del planning') >= 0 || normal.indexOf('linea') >= 0)) cab = r;
    }
    if (cab < 0) return { error: 'No encontramos la fila de títulos (Línea del planning, Modalidad…). Usa un Excel exportado desde aquí o con esas columnas.' };
    var titulos = filas[cab].map(C.normal);
    Object.keys(ALIAS).forEach(function (k) {
      for (var i = 0; i < ALIAS[k].length; i++) {
        var p = titulos.indexOf(ALIAS[k][i]);
        if (p >= 0) { col[k] = p; return; }
      }
    });
    function v(fila, k) { return col[k] === undefined ? '' : fila[col[k]]; }
    function t(fila, k) { var x = v(fila, k); return x instanceof Date ? '' : String(x == null ? '' : x).trim(); }
    var acts = [];
    for (var i = cab + 1; i < filas.length; i++) {
      var fila = filas[i], titulo = t(fila, 'titulo'), tipo = t(fila, 'tipo');
      if (!titulo && !tipo) continue;
      if (!t(fila, 'linea') && !t(fila, 'modalidad')) continue;
      var cuando = null, cod = C.normal(t(fila, 'codigo')), x;
      if ((x = /^dia:(\d{4}-\d{2}-\d{2})$/.exec(cod))) cuando = { tipo: 'dia', fecha: x[1] };
      else if ((x = /^mes:(\d{1,2})$/.exec(cod))) cuando = { tipo: 'mes', mes: +x[1] };
      else if ((x = /^q:([1-4])$/.exec(cod))) cuando = { tipo: 'q', q: +x[1] };
      else if ((x = /^rango:(\d{1,2})-(\d{1,2})$/.exec(cod))) cuando = { tipo: 'rango', desde: +x[1], hasta: +x[2] };
      if (!cuando) {
        var f = v(fila, 'fecha'), fs = t(fila, 'fecha');
        if (f instanceof Date && !isNaN(f)) cuando = { tipo: 'dia', fecha: C.iso(f.getFullYear(), f.getMonth() + 1, f.getDate()) };
        else if (typeof f === 'number' && f > 20000 && X.SSF) { var pd = X.SSF.parse_date_code(f); if (pd) cuando = { tipo: 'dia', fecha: C.iso(pd.y, pd.m, pd.d) }; }
        else if ((x = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(fs))) cuando = { tipo: 'dia', fecha: C.iso(+x[3], +x[2], +x[1]) };
      }
      if (!cuando) {
        var texto = C.normal(t(fila, 'mes') + ' ' + t(fila, 'fecha'));
        if (/todo el ano|enero a diciembre/.test(texto)) cuando = { tipo: 'rango', desde: 1, hasta: 12 };
        else {
          var meses = C.MESES.map(C.normal), encontrados = [];
          meses.forEach(function (mes, k) { var p = texto.indexOf(mes); if (p >= 0) encontrados.push([p, k + 1]); });
          encontrados.sort(function (a, b) { return a[0] - b[0]; });
          if (encontrados.length >= 2 && /\ba\b/.test(texto)) cuando = { tipo: 'rango', desde: encontrados[0][1], hasta: encontrados[encontrados.length - 1][1] };
          else if (encontrados.length) cuando = { tipo: 'mes', mes: encontrados[0][1] };
        }
      }
      if (!cuando) {
        var q = /q\s*([1-4])/i.exec(t(fila, 'trimestre'));
        if (q) cuando = { tipo: 'q', q: +q[1] };
      }
      cuando = C.cuandoValido(cuando, anio);
      if (!cuando) { cuando = { tipo: 'q', q: 1 }; avisos.push('Fila ' + (i + 1) + ' («' + (titulo || tipo) + '»): sin fecha clara, quedó en Q1 sin mes.'); }
      acts.push({
        titulo: titulo || tipo, tipo: tipo, linea: t(fila, 'linea'), modalidad: t(fila, 'modalidad'), cuando: cuando,
        publico: t(fila, 'publico'), lugar: t(fila, 'lugar'), costo: t(fila, 'costo'), estado: t(fila, 'estado'),
        area: t(fila, 'area'), persona: t(fila, 'persona'), notas: t(fila, 'notas'), orden: acts.length
      });
    }
    return { actividades: acts, avisos: avisos };
  }
  function importarExcel(archivo) {
    if (!archivo || !S.puedeEditar) return;
    if (archivo.size > 5 * 1024 * 1024) { C.toast('El archivo pesa más de 5 MB. Usa un Excel más liviano.', 'error'); return; }
    C.toast('Leyendo el Excel…');
    var X;
    cargarExcel().then(function (x) { X = x; return archivo.arrayBuffer(); }).then(function (buf) {
      var libro = X.read(buf, { cellDates: true });
      var hoja = libro.SheetNames.filter(function (n) { return /actividad/i.test(n); })[0] || libro.SheetNames[0];
      var filas = X.utils.sheet_to_json(libro.Sheets[hoja], { header: 1, raw: true, defval: '' });
      var anio = S.datos ? S.datos.anio : 2027;
      var r = interpretarFilas(filas, X, anio);
      if (r.error) { C.toast(r.error, 'error'); return; }
      if (!r.actividades.length) { C.toast('No encontramos actividades en la hoja «' + hoja + '».', 'error'); return; }
      confirmarImportacion(r, archivo.name, hoja);
    }).catch(function (e) { C.toast(e && e.message && /Excel/.test(e.message) ? e.message : 'No pudimos leer ese archivo. Revisa que sea un Excel (.xlsx).', 'error'); });
  }
  function confirmarImportacion(r, nombre, hoja) {
    var hayDatos = S.datos && S.datos.actividades.length;
    var m = C.modal({
      titulo: 'Importar desde Excel', chico: true,
      html: '<p class="p-sub">Encontramos <strong>' + r.actividades.length + ' actividades</strong> en la hoja «' + esc(hoja) + '» de ' + esc(nombre) + '.</p>' +
        (r.avisos.length ? '<div class="alert alert-y mb"><i class="ti ti-alert-triangle" aria-hidden="true"></i><div>' + r.avisos.slice(0, 5).map(esc).join('<br>') + (r.avisos.length > 5 ? '<br>Y ' + (r.avisos.length - 5) + ' más.' : '') + '</div></div>' : '') +
        (hayDatos ? '<p class="p-sub" style="margin-bottom:0">Puedes agregarlas a la planificación actual o reemplazarla completa. En ambos casos puedes deshacer.</p>' : ''),
      pie: '<button class="btn btn-line" type="button" data-cerrar>Cancelar</button>' +
        (hayDatos ? '<button class="btn btn-line" type="button" data-agregar>Agregar</button><button class="btn btn-primary" type="button" data-reemplazar>Reemplazar todo</button>'
          : '<button class="btn btn-primary" type="button" data-reemplazar>Importar</button>')
    });
    m.$('[data-cerrar]').addEventListener('click', function () { m.cerrar(); });
    function aplicar(reemplazar) {
      m.cerrar(true);
      if (!S.datos) {
        // Primera vez: usa las listas del plan inicial como base
        fetch('plan-inicial-2027.json', { cache: 'no-store' }).then(function (x) { return x.json(); }).catch(function () { return {}; }).then(function (plan) {
          plan.actividades = r.actividades;
          S.datos = C.normalizarDatos(plan);
          S.sesion.unshift({ etiqueta: 'Importa ' + r.actividades.length + ' actividades desde Excel', hora: Date.now() });
          C.marcarCambio('Importa ' + r.actividades.length + ' actividades desde Excel');
          pintar();
          C.toast('Se importaron ' + r.actividades.length + ' actividades.', 'ok');
        });
        return;
      }
      var etiqueta = (reemplazar ? 'Reemplaza la planificación con ' : 'Agrega ') + r.actividades.length + ' actividades desde Excel';
      if (cambiar(etiqueta, function (d) {
        var nuevas = C.clonar(r.actividades);
        d.actividades = reemplazar ? nuevas : d.actividades.concat(nuevas);
      })) C.toast(reemplazar ? 'Se reemplazó la planificación con el Excel.' : 'Se agregaron ' + r.actividades.length + ' actividades.', 'ok', DESHACER);
    }
    if (m.$('[data-agregar]')) m.$('[data-agregar]').addEventListener('click', function () { aplicar(false); });
    m.$('[data-reemplazar]').addEventListener('click', function () {
      if (!hayDatos) { aplicar(true); return; }
      C.confirmar({ titulo: 'Reemplazar todo', texto: 'Se borrarán las ' + S.datos.actividades.length + ' actividades actuales y quedarán las del Excel. Puedes deshacerlo.', si: 'Reemplazar', peligro: true })
        .then(function (si) { if (si) aplicar(true); });
    });
  }

  // ── Menú "Más" ───────────────────────────────────────────────────────
  function abrirMenu(abrir) {
    var menu = $('#menuMas'), btn = $('#btnMas');
    menu.hidden = !abrir;
    btn.setAttribute('aria-expanded', abrir);
    if (abrir) { var p = $$('#menuMas button:not([hidden])')[0]; if (p) p.focus(); }
  }
  function accionMenu(accion) {
    abrirMenu(false);
    if (accion === 'historial') abrirHistorial();
    else if (accion === 'metas') abrirMetas();
    else if (accion === 'listas') abrirListas();
    else if (accion === 'exportar') exportarExcel();
    else if (accion === 'importar') $('#inputExcel').click();
  }

  // ── Eventos ──────────────────────────────────────────────────────────
  function enlazarApp() {
    $('#btnSalir').addEventListener('click', salir);
    $('#estGuardado').addEventListener('click', function () {
      if (C.G.estado === 'choque') alChoque();
      else if (C.G.estado === 'error' && !C.G.bloqueado) C.guardarYa();
    });
    $('#btnNueva').addEventListener('click', function () { abrirFicha(null); });
    $('#btnDeshacer').addEventListener('click', deshacer);
    $('#btnRehacer').addEventListener('click', rehacer);

    function cambiarPestana(p) {
      S.pestana = p;
      guardarPreferencias();
      pintar();
      $(p === 'visual' ? '#tabVisual' : '#tabTabla').focus();
    }
    $('#tabVisual').addEventListener('click', function () { cambiarPestana('visual'); });
    $('#tabTabla').addEventListener('click', function () { cambiarPestana('tabla'); });
    $('.crm-tabs').addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); cambiarPestana(S.pestana === 'visual' ? 'tabla' : 'visual'); }
    });

    var tBuscar = null;
    $('#fBuscar').addEventListener('input', function () {
      var v = this.value;
      clearTimeout(tBuscar);
      tBuscar = setTimeout(function () { S.filtros.texto = v; pintar(); }, 200);
    });
    $('#fEstado').addEventListener('change', function () { S.filtros.estado = this.value; pintar(); });
    $('#btnLimpiar').addEventListener('click', function () {
      S.filtros = { texto: '', lineas: {}, modalidades: {}, estado: '' };
      $('#fBuscar').value = '';
      pintar();
    });
    $('#leyenda').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var l = b.getAttribute('data-filtro-linea'), mo = b.getAttribute('data-filtro-mod');
      if (l !== null) alternarFiltro(S.filtros.lineas, l, S.datos.listas.lineas);
      if (mo !== null) alternarFiltro(S.filtros.modalidades, mo, S.datos.listas.modalidades);
      pintar();
    });
    // Leyenda: el primer toque deja ver solo esa opción; los siguientes suman o quitan opciones.
    // Si quedan todas o ninguna, se vuelve a ver todo. "ocultas" guarda las que no se muestran.
    function alternarFiltro(ocultas, nombre, lista) {
      var todos = lista.map(function (x) { return x.nombre; });
      if (!Object.keys(ocultas).length) todos.forEach(function (n) { if (n !== nombre) ocultas[n] = true; });
      else if (ocultas[nombre]) delete ocultas[nombre];
      else ocultas[nombre] = true;
      var visibles = todos.filter(function (n) { return !ocultas[n]; }).length;
      if (!visibles || visibles === todos.length) Object.keys(ocultas).forEach(function (k) { delete ocultas[k]; });
    }

    $('#segVista').addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]');
      if (!b) return;
      S.vista = b.getAttribute('data-v');
      guardarPreferencias();
      pintar();
    });
    $('#segQ').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-q')) S.qMovil = +b.getAttribute('data-q');
      if (b.hasAttribute('data-lq')) { S.lineaQ = +b.getAttribute('data-lq'); if (S.lineaQ) S.qMovil = S.lineaQ; }
      guardarPreferencias();
      pintar();
    });

    // Clics dentro de las vistas (tarjetas, filas y botones)
    function clicVista(e) {
      var b = e.target.closest('button');
      if (!b) return;
      var id;
      if ((id = b.getAttribute('data-mover'))) abrirMover(id);
      else if ((id = b.getAttribute('data-abrir'))) abrirFicha(id);
      else if ((id = b.getAttribute('data-cuando'))) editarCuando(id);
      else if ((id = b.getAttribute('data-duplicar'))) duplicar(id, false);
      else if ((id = b.getAttribute('data-eliminar'))) eliminar(id);
      else if (b.hasAttribute('data-nueva-mes')) abrirFicha(null, { cuando: { tipo: 'mes', mes: +b.getAttribute('data-nueva-mes') } });
      else if (b.hasAttribute('data-nueva-q')) abrirFicha(null, { cuando: { tipo: 'q', q: +b.getAttribute('data-nueva-q') } });
    }
    $('#vistaCont').addEventListener('click', clicVista);
    $('#tablaCont').addEventListener('click', clicVista);
    $('#tablaCont').addEventListener('change', function (e) {
      var t = e.target, tr = t.closest('tr[data-id]');
      if (!tr || !t.hasAttribute('data-campo')) return;
      cambiarCampo(tr.getAttribute('data-id'), t.getAttribute('data-campo'), t.value);
    });
    // En la tabla, Enter en un campo de texto guarda y baja a la fila siguiente
    $('#tablaCont').addEventListener('keydown', function (e) {
      var t = e.target;
      if (e.key !== 'Enter' || t.tagName !== 'INPUT' || !t.hasAttribute('data-campo')) return;
      e.preventDefault();
      var tr = t.closest('tr'), sig = tr.nextElementSibling;
      while (sig && !sig.hasAttribute('data-id')) sig = sig.nextElementSibling;
      var campo = t.getAttribute('data-campo');
      var destino = sig ? '[data-id="' + sig.getAttribute('data-id') + '"] [data-campo="' + campo + '"]' : null;
      t.blur();
      if (destino) setTimeout(function () { var el = $(destino); if (el) el.focus(); }, 10);
    });

    $('#btnMas').addEventListener('click', function (e) { e.stopPropagation(); abrirMenu($('#menuMas').hidden); });
    $('#menuMas').addEventListener('click', function (e) {
      var b = e.target.closest('[data-accion]');
      if (b) accionMenu(b.getAttribute('data-accion'));
    });
    $('#menuMas').addEventListener('keydown', function (e) {
      var items = $$('#menuMas button:not([hidden])'), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Escape') { abrirMenu(false); $('#btnMas').focus(); }
    });
    document.addEventListener('click', function (e) { if (!$('#menuMas').hidden && !e.target.closest('.menu-wrap')) abrirMenu(false); });

    $('#inputExcel').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      importarExcel(f);
    });

    // Atajos: Ctrl+Z deshace, Ctrl+Y o Ctrl+Mayús+Z rehace (fuera de los campos de texto)
    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || $('#vApp').hidden || $('.modal-fondo')) return;
      var t = e.target, enCampo = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (enCampo) return;
      var k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); deshacer(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); rehacer(); }
    });

    var tMedir = null;
    window.addEventListener('resize', function () {
      clearTimeout(tMedir);
      tMedir = setTimeout(function () { if (medir() && S.datos && !$('#vApp').hidden) pintar(); }, 150);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') revisarOtros();
      else if (C.hayPendientes()) C.guardarYa();
    });
    window.addEventListener('beforeunload', function (e) {
      if (S.adaptador && C.hayPendientes()) {
        C.guardarYa();
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  // Para las vistas
  C.app = {
    puedeEditar: function () { return S.puedeEditar; },
    buscar: buscar,
    soltar: soltar
  };

  // ── Inicio ───────────────────────────────────────────────────────────
  function iniciar() {
    leerPreferencias();
    medir();
    enlazarEntrada();
    enlazarApp();
    if (/[?&]local=1(&|$)/.test(location.search)) { entrar(C.crearLocal(), true); return; }
    var clave = C.claveGuardada();
    if (clave) entrar(C.crearGitHub(clave), true);
    else mostrarEntrada();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})(window.RCRM = window.RCRM || {});
