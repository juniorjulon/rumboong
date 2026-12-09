/* =====================================================================
   RUMBO CRM · Planificación: aplicación
   Entrada con clave, pestañas (Resumen, Vista visual, Tabla y Parámetros),
   barra y filtros, deshacer y rehacer, ficha de actividad (con tipo y línea),
   "Mover a…", historial de versiones, Excel y aviso cuando otra persona
   guarda al mismo tiempo. El resumen y los parámetros viven en sus archivos.
   ===================================================================== */
(function (C) {
  'use strict';

  var $ = C.$, $$ = C.$$, esc = C.esc;
  var PREFS = 'rcrm-preferencias';
  var EXCEL = {
    src: 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.mini.min.js',
    integridad: 'sha384-NG/W3xvO3ynQEcDQYIOcZTXRtwUs83cLv1FIl9PuqWPDuNhsMRF6wutlNLFwlb71'
  };

  var PESTANAS = ['resumen', 'visual', 'tabla', 'parametros'];
  var S = C.S = {
    datos: null, adaptador: null, modo: 'github', usuario: '', puedeEditar: false, formatoNuevo: false,
    pestana: 'resumen', vista: 'tablero', qMovil: 1, lineaQ: 0, paramSec: 'tipos', paramLinea: '',
    filtros: { texto: '', lineas: {}, modalidad: '', estado: '' },
    deshacer: [], rehacer: [], sesion: [],
    punteroFino: false, angosto: false, ancho: 0
  };

  // ── Preferencias de vista (solo en este navegador) ───────────────────
  function leerPreferencias() {
    try {
      var p = JSON.parse(localStorage.getItem(PREFS)) || {};
      if (PESTANAS.indexOf(p.pestana) >= 0) S.pestana = p.pestana;
      if (p.vista === 'linea' || p.vista === 'tablero') S.vista = p.vista;
      if (p.qMovil >= 1 && p.qMovil <= 4) S.qMovil = p.qMovil;
      if (p.lineaQ >= 0 && p.lineaQ <= 4) S.lineaQ = p.lineaQ;
      if (p.paramSec === 'tipos' || p.paramSec === 'metas' || p.paramSec === 'listas') S.paramSec = p.paramSec;
    } catch (e) { /* nada */ }
  }
  function guardarPreferencias() {
    try { localStorage.setItem(PREFS, JSON.stringify({ pestana: S.pestana, vista: S.vista, qMovil: S.qMovil, lineaQ: S.lineaQ, paramSec: S.paramSec })); } catch (e) { /* nada */ }
  }
  function medir() {
    var antes = S.angosto + '|' + S.punteroFino + '|' + (S.ancho < 1000) + '|' + (S.ancho < 900);
    S.ancho = window.innerWidth;
    S.angosto = S.ancho <= 760;
    S.punteroFino = window.matchMedia('(pointer: fine)').matches;
    if (S.ancho < 1000 && !S.lineaQ) S.lineaQ = S.qMovil || 1;
    return antes !== S.angosto + '|' + S.punteroFino + '|' + (S.ancho < 1000) + '|' + (S.ancho < 900);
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

  // Mover una actividad a un mes o al "sin mes" de un Q (tablero, línea de tiempo, tabla y "Mover a…").
  // o.origen: mes desde el que se arrastró (una actividad de varios meses aparece en cada mes).
  // o.inicio: zona.valor ya es el mes en que debe empezar. o.linea: línea de la fila donde se soltó.
  function soltar(id, zona, idx, ids, o) {
    var a = buscar(id);
    if (!a) return;
    o = o || {};
    var anio = S.datos.anio, res;
    if (zona.tipo === 'q') res = { cuando: C.aSoloQ(zona.valor), aviso: '' };
    else {
      var inicio = zona.valor, r = C.mesesDe(a.cuando);
      if (C.variosMeses(a.cuando) && !o.inicio && o.origen) inicio = Math.max(1, Math.min(12, r[0] + zona.valor - o.origen));
      // Soltar en un mes que ya ocupa (sin cambiar de inicio) solo cambia el orden
      res = C.variosMeses(a.cuando) && !o.inicio && o.origen === zona.valor ? { cuando: a.cuando, aviso: '' } : C.moverAMes(a.cuando, inicio, anio);
    }
    var linea = o.linea && o.linea !== a.linea ? o.linea : '', avisoLinea = '';
    // La línea la define el tipo: solo cambia si ese tipo también existe en la otra línea
    if (linea && a.tipo && !C.tipoDe(a.tipo, linea)) {
      avisoLinea = '«' + a.tipo + '» es un tipo de ' + a.linea + ', así que se quedó en esa línea. Para cambiarlo, ve a Parámetros.';
      linea = '';
    }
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
      var extra = [res.aviso, avisoLinea].filter(Boolean).join(' ');
      C.toast('«' + titulo + '» pasó ' + partes.join(' y ') + '.' + (extra ? ' ' + extra : ''), extra ? 'aviso' : 'ok', DESHACER);
    } else if (avisoLinea) C.toast(avisoLinea, 'aviso');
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
    // El tipo trae su línea
    if (campo === 'tipo') {
      var t = C.vistas.leerTipo(valor);
      if (!t) { pintar(); return; }
      var cambiaLinea = t.nombre && t.linea !== a.linea;
      if (cambiar('Cambia el tipo de «' + a.titulo + '»' + (cambiaLinea ? ' (línea ' + t.linea + ')' : ''), function (d) {
        var x = buscarEn(d, id);
        x.tipo = t.nombre;
        if (t.nombre) x.linea = t.linea;
      }) && cambiaLinea) C.toast('«' + a.titulo + '» pasó a la línea ' + t.linea + ', la de su tipo.', 'ok', DESHACER);
      return;
    }
    if (campo === 'linea' && a.tipo && !C.tipoDe(a.tipo, valor)) {
      C.toast('La línea la define el tipo «' + a.tipo + '». Cambia el tipo o edítalo en Parámetros.', 'error');
      pintar();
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
    if (!ae || ae === document.body || !$('#vApp').contains(ae)) return null;
    var f = ae.getAttribute('data-foco');
    if (f) return '[data-foco="' + f + '"]';
    var dueno = ae.closest && ae.closest('[data-id]');
    if (dueno && ae.getAttribute('data-campo')) return '[data-id="' + dueno.getAttribute('data-id') + '"] [data-campo="' + ae.getAttribute('data-campo') + '"]';
    // En el tablero una actividad de varios meses está en varias zonas: se vuelve a la misma
    var zona = ae.closest && ae.closest('.zona[data-valor]');
    var pre = zona ? '.zona[data-zona="' + zona.getAttribute('data-zona') + '"][data-valor="' + zona.getAttribute('data-valor') + '"] ' : '';
    var claves = ['data-abrir', 'data-mover', 'data-cuando', 'data-duplicar', 'data-filtro-linea', 'data-tab'];
    for (var i = 0; i < claves.length; i++) {
      var v = ae.getAttribute(claves[i]);
      if (v) return pre + '[' + claves[i] + '="' + v.replace(/["\\]/g, '\\$&') + '"]';
    }
    return null;
  }
  function devolverFoco(sel) {
    if (!sel || $('.modal-fondo')) return;
    var el = null;
    try { el = $(sel); } catch (e) { el = null; }
    if (el && el !== document.activeElement) el.focus({ preventScroll: true });
  }

  var AYUDA_TABLA = {
    angosto: 'Toca una actividad para ver o cambiar todos sus datos.',
    editar: 'Escribe directo en las celdas. Para poner un día o un rango de fechas, toca la celda Fecha. Arrastra una fila desde su asa para llevarla a otro mes.',
    ver: 'Toca el ojo de una fila para ver su ficha completa.'
  };
  function pintar() {
    clearTimeout(pintarPendiente);
    if (!S.datos) { pintarVacio(); return; }
    var foco = recordarFoco(), p = S.pestana;
    $('#vacio').hidden = true;
    $('#zonaPlan').hidden = false;
    $('#cabAcc').hidden = false;
    $('#tAnio').textContent = S.datos.anio;
    $$('[data-tab]').forEach(function (b) {
      var on = b.getAttribute('data-tab') === p;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    });
    PESTANAS.forEach(function (x) { $('#panel-' + x).hidden = x !== p; });
    var conFiltros = p === 'visual' || p === 'tabla';
    $('#barraFil').hidden = !conFiltros;
    $('#leyenda').hidden = !conFiltros;
    pintarBarra();
    if (conFiltros) C.vistas.leyenda($('#leyenda'));
    if (p === 'resumen') C.resumen.pintar($('#resumenCont'));
    else if (p === 'visual') {
      pintarSegmentos();
      C.vistas.simbolos($('#simbolos'));
      if (S.vista === 'tablero') C.vistas.tablero($('#vistaCont'));
      else C.vistas.linea($('#vistaCont'));
    } else if (p === 'tabla') {
      $('#ayudaTabla').textContent = S.angosto ? AYUDA_TABLA.angosto : S.puedeEditar ? AYUDA_TABLA.editar : AYUDA_TABLA.ver;
      C.vistas.tabla($('#tablaCont'));
    } else C.parametros.pintar($('#paramCont'));
    devolverFoco(foco);
  }

  function pintarBarra() {
    var ed = S.puedeEditar;
    $('#btnNueva').hidden = !ed || S.pestana === 'parametros';
    $('#btnDeshacer').hidden = !ed;
    $('#btnRehacer').hidden = !ed;
    $('#btnImportar').hidden = !ed;
    $('#btnDeshacer').disabled = !S.deshacer.length;
    $('#btnRehacer').disabled = !S.rehacer.length;
    $('#btnDeshacer').title = S.deshacer.length ? 'Deshacer: ' + S.deshacer[S.deshacer.length - 1].etiqueta : 'Nada que deshacer';
    $('#btnRehacer').title = S.rehacer.length ? 'Rehacer: ' + S.rehacer[S.rehacer.length - 1].etiqueta : 'Nada que rehacer';
    $('#barra').hidden = !ed && S.pestana !== 'visual' && S.pestana !== 'tabla';
    var L = S.datos.listas, f = S.filtros;
    // Un filtro que apunta a algo que ya no existe se quita solo
    if (f.estado && !L.estados.some(function (e) { return e.nombre === f.estado; })) f.estado = '';
    if (f.modalidad && !L.modalidades.some(function (e) { return e.nombre === f.modalidad; })) f.modalidad = '';
    Object.keys(f.lineas).forEach(function (k) { if (!C.lineaDe(k)) delete f.lineas[k]; });
    var corto = S.ancho < 900;
    $('#fEstado').innerHTML = '<option value="">' + (corto ? 'Estado' : 'Todos los estados') + '</option>' + L.estados.map(function (e) {
      return '<option value="' + esc(e.nombre) + '"' + (e.nombre === f.estado ? ' selected' : '') + '>' + esc(e.nombre) + '</option>';
    }).join('');
    $('#fModalidad').innerHTML = '<option value="">' + (corto ? 'Modalidad' : 'Todas las modalidades') + '</option>' + L.modalidades.map(function (e) {
      return '<option value="' + esc(e.nombre) + '"' + (e.nombre === f.modalidad ? ' selected' : '') + '>' + esc(e.nombre) + '</option>';
    }).join('');
    $('#fEstado').classList.toggle('activo', !!f.estado);
    $('#fModalidad').classList.toggle('activo', !!f.modalidad);
    if (document.activeElement !== $('#fBuscar')) $('#fBuscar').value = f.texto;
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
    $('#cabAcc').hidden = true;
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
      // Datos guardados por una versión más nueva de esta página: se pueden ver, pero no guardar encima
      S.formatoNuevo = !!(r.datos && +r.datos.formato > C.FORMATO);
      if (S.formatoNuevo) S.puedeEditar = false;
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
      $('#avisoLecturaTxt').textContent = S.formatoNuevo
        ? 'Hay una versión más nueva del CRM. Recarga la página (Ctrl + F5) para poder editar.'
        : 'Solo puedes ver. Tu clave no permite guardar cambios.';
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
        verificarFormato(r.datos);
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
  // ¿Está escribiendo en un campo? Entonces no se repinta para no borrar lo que escribe.
  function escribiendo() {
    var ae = document.activeElement;
    return !!(ae && ae !== $('#fBuscar') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && $('#vApp').contains(ae));
  }
  function verificarFormato(datos) {
    if (datos && +datos.formato > C.FORMATO && !S.formatoNuevo) {
      S.formatoNuevo = true;
      S.puedeEditar = false;
      $('#avisoLectura').hidden = false;
      $('#avisoLecturaTxt').textContent = 'Hay una versión más nueva del CRM. Recarga la página (Ctrl + F5) para poder editar.';
      pintarEstado('ok');
    }
  }
  function revisarOtros() {
    if (!S.adaptador || !S.datos && S.modo === 'local' || document.visibilityState !== 'visible') return;
    if (C.hayPendientes() || C.G.bloqueado || $('.modal-fondo') || escribiendo()) return;
    S.adaptador.revisar(C.G.version).then(function (r) {
      // (Si justo empezó a escribir, igual se carga: la consulta ya marcó la versión como vista)
      if (!r.cambio || C.hayPendientes()) return;
      verificarFormato(r.datos);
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

  // Editor de "Cuándo": un día, varios días (rango de fechas), solo mes, varios meses o solo Q
  var TIPOS_CUANDO = [['dia', 'Un día'], ['fechas', 'Varios días'], ['mes', 'Solo mes'], ['rango', 'Varios meses'], ['q', 'Solo Q']];
  function htmlCuando(c, anio) {
    var m0 = C.mesesDe(c)[0], fecha = c.tipo === 'dia' ? c.fecha : c.tipo === 'fechas' ? c.desde : C.iso(anio, m0, 1);
    var ini = c.tipo === 'fechas' ? c.desde : fecha, fin = c.tipo === 'fechas' ? c.hasta : (fecha < anio + '-12-31' ? C.sumarDias(fecha, 1) : fecha);
    var r = C.mesesDe(c), desde = c.tipo === 'rango' ? c.desde : r[0], hasta = c.tipo === 'rango' ? c.hasta : Math.max(r[1], Math.min(12, r[0] + 2));
    if (hasta <= desde) { desde = Math.min(desde, 11); hasta = desde + 1; }
    var lim = ' min="' + anio + '-01-01" max="' + anio + '-12-31"';
    return '<fieldset class="cuando ancho-total"><legend class="form-label">Cuándo</legend>' +
      '<div class="seg cuando-seg" role="radiogroup" aria-label="Tipo de fecha">' + TIPOS_CUANDO.map(function (t) {
        return '<button type="button" role="radio" data-tc="' + t[0] + '" class="' + (c.tipo === t[0] ? 'on' : '') + '" aria-checked="' + (c.tipo === t[0]) + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="cuando-p" data-p="dia"' + (c.tipo !== 'dia' ? ' hidden' : '') + '>' +
        campo('c-fecha', 'Fecha', '<input class="form-input" type="date" id="c-fecha"' + lim + ' value="' + fecha + '">') +
        '<div class="cuando-info" id="c-info" aria-live="polite"></div></div>' +
      '<div class="cuando-p" data-p="fechas"' + (c.tipo !== 'fechas' ? ' hidden' : '') + '><div class="fila-2">' +
        campo('c-ini', 'Desde', '<input class="form-input" type="date" id="c-ini"' + lim + ' value="' + ini + '">') +
        campo('c-fin', 'Hasta', '<input class="form-input" type="date" id="c-fin"' + lim + ' value="' + fin + '">') + '</div>' +
        '<div class="cuando-info" id="c-info2" aria-live="polite"></div></div>' +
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
  function htmlAviso(av) {
    return av ? '<span class="cuando-aviso"><i class="ti ti-alert-triangle" aria-hidden="true"></i> ' + esc(av.texto) + '</span>' : '';
  }
  function enlazarCuando(m, anio) {
    var info = m.$('#c-info'), fecha = m.$('#c-fecha'), info2 = m.$('#c-info2'), ini = m.$('#c-ini'), fin = m.$('#c-fin');
    function delAnio(v) { var f = C.leerIso(v); return f && f.a === anio; }
    function mostrarInfo() {
      var v = fecha.value;
      info.innerHTML = delAnio(v) ? '<span>' + esc(C.mayus(C.textoDia(v))) + '</span>' + htmlAviso(C.avisoDia(v)) : '';
    }
    function mostrarRango() {
      var a = ini.value, b = fin.value;
      if (!delAnio(a) || !delAnio(b)) { info2.innerHTML = ''; return; }
      if (b <= a) { info2.innerHTML = '<span class="cuando-aviso">La fecha "Hasta" debe ser después de "Desde".</span>'; return; }
      var c = { tipo: 'fechas', desde: a, hasta: b }, r = C.mesesDe(c), n = C.diasEntre(a, b) + 1;
      var meses = [];
      for (var k = r[0]; k <= r[1]; k++) meses.push(C.MESES[k - 1].toLowerCase());
      info2.innerHTML = '<span>' + n + ' días: ' + esc(C.textoCuando(c).replace(/^Del /, 'del ')) + '.</span>' +
        (meses.length > 1 ? '<span>Aparece en ' + esc(meses.slice(0, -1).join(', ') + ' y ' + meses[meses.length - 1]) + '.</span>' : '') + htmlAviso(C.avisoCuando(c));
    }
    fecha.addEventListener('input', mostrarInfo);
    fecha.addEventListener('change', mostrarInfo);
    // Si "Desde" pasa a "Hasta", "Hasta" se corre para conservar cuántos días dura
    var largo = delAnio(ini.value) && delAnio(fin.value) && fin.value > ini.value ? C.diasEntre(ini.value, fin.value) : 1;
    ini.addEventListener('change', function () {
      if (delAnio(ini.value)) {
        if (!delAnio(fin.value) || fin.value <= ini.value) {
          var nuevo = C.sumarDias(ini.value, Math.max(1, largo));
          fin.value = nuevo.slice(0, 4) === String(anio) ? nuevo : anio + '-12-31';
        }
        largo = Math.max(1, C.diasEntre(ini.value, fin.value));
      }
      mostrarRango();
    });
    fin.addEventListener('change', function () { if (delAnio(ini.value) && delAnio(fin.value) && fin.value > ini.value) largo = C.diasEntre(ini.value, fin.value); mostrarRango(); });
    ini.addEventListener('input', mostrarRango);
    fin.addEventListener('input', mostrarRango);
    mostrarInfo();
    mostrarRango();
    m.$$('[data-tc]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-tc');
        // Al pasar de un día a varios (o al revés) se lleva la fecha que ya estaba
        if (t === 'fechas' && delAnio(fecha.value) && m.$('[data-tc="dia"]').classList.contains('on')) {
          ini.value = fecha.value;
          if (!delAnio(fin.value) || fin.value <= ini.value) fin.value = ini.value < anio + '-12-31' ? C.sumarDias(ini.value, 1) : ini.value;
          mostrarRango();
        }
        if (t === 'dia' && delAnio(ini.value) && m.$('[data-tc="fechas"]').classList.contains('on')) { fecha.value = ini.value; mostrarInfo(); }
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
    if (t === 'fechas') {
      var a = m.$('#c-ini').value, z = m.$('#c-fin').value, fa = C.leerIso(a), fz = C.leerIso(z);
      if (!fa || fa.a !== anio) return { error: 'Elige la fecha "Desde" (de ' + anio + ').', campo: m.$('#c-ini') };
      if (!fz || fz.a !== anio) return { error: 'Elige la fecha "Hasta" (de ' + anio + ').', campo: m.$('#c-fin') };
      if (z <= a) return { error: '"Hasta" debe ser después de "Desde". Si es un solo día, elige Un día.', campo: m.$('#c-fin') };
      return { cuando: { tipo: 'fechas', desde: a, hasta: z } };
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
    var modalidad = L.modalidades.filter(function (x) { return x.nombre === S.filtros.modalidad; })[0] || L.modalidades[0];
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
      '<div class="campo"><label class="form-label" for="f-tipo">Tipo de actividad</label><select class="form-select" id="f-tipo">' + C.vistas.opcionesTipo(a.tipo, a.linea) + '</select>' +
        (ed ? '<button class="link-btn en-linea ficha-nuevo-tipo" type="button" data-nuevo-tipo><i class="ti ti-plus" aria-hidden="true"></i> Crear un tipo nuevo</button>' : '') + '</div>' +
      campo('f-linea', 'Línea del planning', '<select class="form-select" id="f-linea">' + opciones(L.lineas, a.linea) + '</select>', '<span id="f-linea-ayuda"></span>') +
      campo('f-modalidad', 'Modalidad', '<select class="form-select" id="f-modalidad">' + opciones(L.modalidades, a.modalidad) + '</select>') +
      campo('f-estado', 'Estado', '<select class="form-select" id="f-estado">' + opciones(L.estados, a.estado) + '</select>') +
      htmlCuando(a.cuando, anio) +
      campo('f-publico', 'Público objetivo', '<input class="form-input" id="f-publico" maxlength="200" value="' + esc(a.publico) + '">') +
      campo('f-lugar', 'Lugar o sede', '<input class="form-input" id="f-lugar" maxlength="200" value="' + esc(a.lugar) + '" placeholder="Ej.: Zoom o Colegio por definir">') +
      campo('f-costo', 'Costo', '<select class="form-select" id="f-costo">' + opciones(L.costos, a.costo, 'Sin definir') + '</select>') +
      campo('f-area', 'Área responsable', '<select class="form-select" id="f-area">' + opciones(L.areas, a.area, 'Sin área') + '</select>') +
      campo('f-persona', 'Persona responsable', '<input class="form-input" id="f-persona" maxlength="120" value="' + esc(a.persona) + '">') +
      campo('f-notas', 'Notas', '<textarea class="form-textarea" id="f-notas" rows="3" maxlength="3000">' + esc(a.notas) + '</textarea>', 'No escribas datos personales: la planificación se guarda en GitHub.', true) +
      '</div></fieldset></form>';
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
    // El tipo trae su línea: con tipo, la línea queda fija; sin tipo, se elige a mano
    function sincronizarLinea() {
      var t = C.vistas.leerTipo(m.$('#f-tipo').value), sel = m.$('#f-linea'), ayuda = m.$('#f-linea-ayuda');
      if (t && t.nombre) {
        sel.value = t.linea;
        sel.disabled = true;
        ayuda.textContent = 'La pone el tipo «' + t.nombre + '». Para cambiarla, edita el tipo en Parámetros.';
      } else {
        sel.disabled = !ed;
        ayuda.textContent = ed ? 'Sin tipo, elige la línea aquí.' : '';
      }
    }
    sincronizarLinea();
    m.$('#f-tipo').addEventListener('change', sincronizarLinea);
    enlazarCuando(m, anio);
    inicial = foto();
    m.$('#formFicha').addEventListener('submit', function (e) { e.preventDefault(); if (ed) guardarFicha(); });
    m.$$('[data-cerrar]').forEach(function (b) { b.addEventListener('click', function () { m.cerrar(); }); });
    if (!ed) return;

    // Crear un tipo sin salir de la ficha (queda guardado aunque luego canceles la ficha)
    m.$('[data-nuevo-tipo]').addEventListener('click', function () {
      var lineaActual = m.$('#f-linea').value;
      var v = C.modal({
        titulo: 'Crear un tipo de actividad', chico: true,
        html: '<form id="formTipo" novalidate>' +
          campo('nt-nombre', 'Nombre del tipo', '<input class="form-input" id="nt-nombre" maxlength="120" placeholder="Ej.: Rifa" autocomplete="off" autofocus>') +
          campo('nt-linea', 'Línea', '<select class="form-select" id="nt-linea">' + opciones(S.datos.listas.lineas, lineaActual) + '</select>', 'Todas las actividades de este tipo irán en esta línea.') + '</form>',
        pie: '<button class="btn btn-line" type="button" data-no>Cancelar</button><button class="btn btn-primary" type="button" data-si>Crear tipo</button>'
      });
      function crear() {
        var input = v.$('#nt-nombre'), nombre = input.value.replace(/\s+/g, ' ').trim(), linea = v.$('#nt-linea').value;
        if (!nombre) { input.classList.add('invalido'); input.focus(); C.toast('Escribe el nombre del tipo.', 'error'); return; }
        var existente = S.datos.listas.tipos.filter(function (t) { return t.linea === linea && C.normal(t.nombre) === C.normal(nombre); })[0];
        if (!existente) {
          cambiar('Crea el tipo «' + nombre + '» en ' + linea, function (d) { d.listas.tipos.push({ nombre: nombre, linea: linea }); });
          C.toast('Se creó el tipo «' + nombre + '» en ' + linea + '.', 'ok');
        } else C.toast('«' + existente.nombre + '» ya existía en ' + linea + '. Quedó elegido.', 'ok');
        var t = existente || C.tipoDe(nombre, linea);
        v.cerrar(true);
        m.$('#f-tipo').innerHTML = C.vistas.opcionesTipo(t ? t.nombre : '', t ? t.linea : '');
        sincronizarLinea();
        m.$('#f-tipo').focus();
      }
      v.$('[data-no]').addEventListener('click', function () { v.cerrar(); });
      v.$('[data-si]').addEventListener('click', crear);
      v.$('#formTipo').addEventListener('submit', function (e) { e.preventDefault(); crear(); });
      v.$('#nt-nombre').addEventListener('input', function () { this.classList.remove('invalido'); });
    });

    function guardarFicha() {
      var titulo = m.$('#f-titulo').value.replace(/\s+/g, ' ').trim();
      if (!titulo) {
        m.$('#f-titulo').classList.add('invalido');
        m.$('#f-titulo').focus();
        C.toast('Escribe el nombre de la actividad.', 'error');
        return;
      }
      var tipo = C.vistas.leerTipo(m.$('#f-tipo').value);
      if (!tipo) { m.$('#f-tipo').focus(); C.toast('Elige el tipo de actividad otra vez.', 'error'); return; }
      var c = leerCuando(m, anio);
      if (c.error) { c.campo.classList.add('invalido'); c.campo.focus(); C.toast(c.error, 'error'); return; }
      var datos = {
        titulo: titulo, tipo: tipo.nombre, linea: tipo.nombre ? tipo.linea : m.$('#f-linea').value,
        modalidad: m.$('#f-modalidad').value, estado: m.$('#f-estado').value, cuando: c.cuando,
        publico: m.$('#f-publico').value.trim(), lugar: m.$('#f-lugar').value.trim(), costo: m.$('#f-costo').value,
        area: m.$('#f-area').value, persona: m.$('#f-persona').value.trim(), notas: m.$('#f-notas').value.trim()
      };
      var aviso = C.avisoCuando(c.cuando);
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
    enlazarCuando(m, anio);
    m.$$('#formCuando input').forEach(function (x) { x.addEventListener('input', function () { x.classList.remove('invalido'); }); });
    function guardar() {
      var c = leerCuando(m, anio);
      if (c.error) { c.campo.classList.add('invalido'); c.campo.focus(); C.toast(c.error, 'error'); return; }
      var titulo = a.titulo, av = C.avisoCuando(c.cuando);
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
    var zona = C.vistas.zonaDe(a), varios = C.variosMeses(a.cuando), tipo = a.cuando.tipo;
    var html = '<p class="p-sub">Ahora: <strong>' + esc(C.textoCuando(a.cuando)) + '</strong>.' +
      (varios ? ' Elige el mes en que empieza; se mantiene cuánto dura.' : tipo === 'dia' ? ' Se mantiene el número de día.' : tipo === 'fechas' ? ' Se mantienen los días y cuánto dura.' : '') + '</p><div class="mv">';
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
  var CABECERA = ['N.°', 'Trimestre', 'Mes', 'Fecha', 'Fecha fin', 'Día', 'Línea del planning', 'Modalidad', 'Tipo de actividad', 'Actividad específica',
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
    if (c.tipo === 'fechas') return 'fechas:' + c.desde + '/' + c.hasta;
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
      function fechaExcel(s) { var f = C.leerIso(s); return new Date(f.a, f.m - 1, f.d); }
      C.ordenar(d.actividades).forEach(function (a, i) {
        var c = a.cuando;
        var ini = c.tipo === 'dia' ? fechaExcel(c.fecha) : c.tipo === 'fechas' ? fechaExcel(c.desde) : C.fechaTabla(c);
        var fin = c.tipo === 'fechas' ? fechaExcel(c.hasta) : '';
        filas.push([i + 1, C.textoQ(c), C.textoMes(c), ini, fin, C.textoDiaSemana(c),
          a.linea, a.modalidad, a.tipo, a.titulo, a.publico, a.lugar, a.costo, a.estado, a.area, a.persona, a.notas, codigoCuando(c)]);
      });
      var hoja = X.utils.aoa_to_sheet(filas, { cellDates: true, dateNF: 'dd/mm/yyyy' });
      hoja['!cols'] = [5, 10, 12, 12, 12, 11, 20, 12, 24, 38, 30, 28, 10, 16, 24, 18, 50, 16].map(function (w) { return { wch: w }; });
      var L = d.listas, largo = Math.max(L.lineas.length, L.modalidades.length, L.tipos.length, L.estados.length, L.costos.length, L.areas.length);
      var listas = [['Línea del planning', 'Modalidad', 'Tipo de actividad', 'Línea del tipo', 'Estado', 'Costo', 'Área']];
      for (var i = 0; i < largo; i++) {
        listas.push([L.lineas[i] ? L.lineas[i].nombre : '', L.modalidades[i] ? L.modalidades[i].nombre : '',
          L.tipos[i] ? L.tipos[i].nombre : '', L.tipos[i] ? L.tipos[i].linea : '',
          L.estados[i] ? L.estados[i].nombre : '', L.costos[i] || '', L.areas[i] || '']);
      }
      var hojaL = X.utils.aoa_to_sheet(listas);
      hojaL['!cols'] = [22, 14, 28, 22, 28, 12, 28].map(function (w) { return { wch: w }; });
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
    fecha: ['fecha', 'periodo o fecha', 'fecha inicio', 'fecha de inicio', 'desde'],
    fin: ['fecha fin', 'fecha final', 'fecha de fin', 'hasta'],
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
    // Una celda de fecha puede venir como fecha, como número de Excel o como texto dd/mm/aaaa
    function fechaDe(fila, k) {
      var f = v(fila, k), fs = t(fila, k), y;
      if (f instanceof Date && !isNaN(f)) return C.iso(f.getFullYear(), f.getMonth() + 1, f.getDate());
      if (typeof f === 'number' && f > 20000 && X.SSF) { var pd = X.SSF.parse_date_code(f); return pd ? C.iso(pd.y, pd.m, pd.d) : null; }
      if ((y = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(fs))) return C.iso(+y[3], +y[2], +y[1]);
      return null;
    }
    var acts = [];
    for (var i = cab + 1; i < filas.length; i++) {
      var fila = filas[i], titulo = t(fila, 'titulo'), tipo = t(fila, 'tipo');
      if (!titulo && !tipo) continue;
      if (!t(fila, 'linea') && !t(fila, 'modalidad')) continue;
      var cuando = null, cod = C.normal(t(fila, 'codigo')), x;
      if ((x = /^dia:(\d{4}-\d{2}-\d{2})$/.exec(cod))) cuando = { tipo: 'dia', fecha: x[1] };
      else if ((x = /^fechas:(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})$/.exec(cod))) cuando = { tipo: 'fechas', desde: x[1], hasta: x[2] };
      else if ((x = /^mes:(\d{1,2})$/.exec(cod))) cuando = { tipo: 'mes', mes: +x[1] };
      else if ((x = /^q:([1-4])$/.exec(cod))) cuando = { tipo: 'q', q: +x[1] };
      else if ((x = /^rango:(\d{1,2})-(\d{1,2})$/.exec(cod))) cuando = { tipo: 'rango', desde: +x[1], hasta: +x[2] };
      if (!cuando) {
        var ini = fechaDe(fila, 'fecha'), fin = fechaDe(fila, 'fin');
        if (ini && fin && fin !== ini) cuando = { tipo: 'fechas', desde: ini, hasta: fin };
        else if (ini) cuando = { tipo: 'dia', fecha: ini };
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

    function cambiarPestana(p, conFoco) {
      if (PESTANAS.indexOf(p) < 0) return;
      S.pestana = p;
      guardarPreferencias();
      pintar();
      if (conFoco) $('[data-tab="' + p + '"]').focus();
    }
    $('.crm-tabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]');
      if (b) cambiarPestana(b.getAttribute('data-tab'), true);
    });
    $('.crm-tabs').addEventListener('keydown', function (e) {
      var i = PESTANAS.indexOf(S.pestana), n = PESTANAS.length;
      if (e.key === 'ArrowRight') { e.preventDefault(); cambiarPestana(PESTANAS[(i + 1) % n], true); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); cambiarPestana(PESTANAS[(i - 1 + n) % n], true); }
      else if (e.key === 'Home') { e.preventDefault(); cambiarPestana(PESTANAS[0], true); }
      else if (e.key === 'End') { e.preventDefault(); cambiarPestana(PESTANAS[n - 1], true); }
    });
    $('#btnHistorial').addEventListener('click', function () { if (S.datos) abrirHistorial(); });
    $('#btnExportar').addEventListener('click', exportarExcel);
    $('#btnImportar').addEventListener('click', function () { if (S.puedeEditar) $('#inputExcel').click(); });

    var tBuscar = null;
    $('#fBuscar').addEventListener('input', function () {
      var v = this.value;
      clearTimeout(tBuscar);
      tBuscar = setTimeout(function () { S.filtros.texto = v; pintar(); }, 200);
    });
    $('#fEstado').addEventListener('change', function () { S.filtros.estado = this.value; pintar(); });
    $('#fModalidad').addEventListener('change', function () { S.filtros.modalidad = this.value; pintar(); });
    $('#leyenda').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-limpiar')) {
        S.filtros = { texto: '', lineas: {}, modalidad: '', estado: '' };
        $('#fBuscar').value = '';
        pintar();
        var p = $('[data-filtro-linea]');
        if (p) p.focus({ preventScroll: true });
        return;
      }
      var l = b.getAttribute('data-filtro-linea');
      if (l !== null) alternarFiltro(S.filtros.lineas, l, S.datos.listas.lineas);
      pintar();
    });
    // Filtro por línea: el primer toque deja ver solo esa opción; los siguientes suman o quitan opciones.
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

    C.parametros.enlazar($('#paramCont'));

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

  // Para las vistas, el resumen y los parámetros
  C.app = {
    puedeEditar: function () { return S.puedeEditar; },
    buscar: buscar,
    soltar: soltar,
    cambiar: cambiar,
    pintar: pintar,
    guardarPreferencias: guardarPreferencias,
    DESHACER: DESHACER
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
