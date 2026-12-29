/* =====================================================================
   RUMBO · Rifa, generador del equipo (rifa-equipo.html)
   Genera tickets con QR, importa la hoja de ventas y administra la base.
   Pide el correo y la contraseña del panel. La base de datos rechaza
   cualquier cambio sin esa sesión, aunque alguien conozca la dirección.
   ===================================================================== */
(function () {
  'use strict';
  var R = window.RUMBO, T = window.RifaTicket, esc = R.esc;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var C = window.RIFA, D = C.D;
  var ESTADO = C.ESTADO, falla = C.falla, q = C.q, bajar = C.bajar, poner = C.poner, descargar = C.descargar, ocupado = C.ocupado, cuantos = C.cuantos;

  // El generador tiene su propia sesión: siempre pide correo y contraseña, aunque el panel
  // esté abierto, y se cierra al cerrar la pestaña (por eso usa sessionStorage).
  var db = R.demo || !R.cliente ? null : window.supabase.createClient(R.cfg.supabaseUrl, R.cfg.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'rumbo-rifa-sesion', storage: window.sessionStorage, detectSessionInUrl: false }
  });

  // Lo que el equipo hace en la base de datos. Supabase exige una sesión activa.
  if (db) Object.assign(D, {
    rpc: function (n, p) { return q(db.rpc(n, p || {})); },
    equipo: function () { return q(db.from('miembros').select('id, nombre').eq('activo', true).order('orden').order('nombre')); },
    // null: todavía no se ejecutó 06_rifa_promotores.sql, se usa la tabla inicial
    promotores: function () {
      return db.from('rifa_promotores').select('miembro_id, area, desde').then(function (r) {
        if (r.error && /rifa_promotores/.test(r.error.message)) return null;
        if (r.error) throw new Error(falla(r.error.message));
        return r.data;
      });
    },
    sesion: function () { return db.auth.getSession().then(function (r) { return r.data.session ? D.yo(r.data.session.user) : null; }); },
    entrar: function (correo, clave) {
      return q(db.auth.signInWithPassword({ email: correo, password: clave })).then(function (d) { return D.yo(d.user); })
        .then(function (yo) { if (!yo) throw new Error('Tu usuario no está vinculado a un integrante activo. Pide ayuda al administrador del panel.'); return yo; });
    },
    yo: function (u) { return q(db.from('miembros').select('id, nombre, es_coordinador, es_admin').eq('user_id', u.id).eq('activo', true).maybeSingle()); },
    salir: function () { return db.auth.signOut({ scope: 'local' }); },
    tickets: function () { // Supabase entrega 1000 filas por pedido
      var todo = [];
      function pagina(d) {
        return q(db.from('rifa_tickets').select('*, miembros(nombre), rifas!inner(activa, numero_inicial)').eq('rifas.activa', true).order('numero').range(d, d + 999)).then(function (f) {
          todo = todo.concat(f);
          return f.length === 1000 ? pagina(d + 1000) : todo;
        });
      }
      return pagina(0);
    },
    cambiar: function (t, c) {
      return q(db.from('rifa_tickets').update(c).eq('rifa_id', t.rifa_id).eq('numero', t.numero).select('numero'))
        .then(function (f) { if (!f.length) throw new Error('No se guardó el cambio. Actualiza la página.'); });
    }
  });

  /* =================================================================
     VISTA DEL EQUIPO
     ================================================================= */
  var E = { yo: null, tab: 'generar', tickets: [], equipo: [], guardados: [] };
  var caja = $('#vistaEquipo');

  function completo(t) { return Object.assign({}, t, { nombre: T.nombre(t.nombres + ' ' + t.apellidos) }); }
  // Sin emojis: WhatsApp Web los mostraba como un signo de interrogación
  function mensaje(l) {
    return 'Hola ' + T.nombre(l[0].nombres).split(' ')[0] + ', gracias por apoyar a RUMBO.\n\n' +
      (l.length === 1 ? 'Tu ticket es el N° ' + T.numero(l[0].numero) + '.' : 'Tus tickets son: ' + l.map(function (t) { return T.numero(t.numero); }).join(', ') + '.') +
      '\n' + (l.length === 1 ? 'Míralo y descárgalo' : 'Míralos y descárgalos') + ' aquí: ' + T.SITIO + '?t=' + (l.length === 1 ? l[0].codigo : l[0].compra) +
      '\n\nEl sorteo es el ' + T.fechaLarga(C.rifa.fecha).toLowerCase() + (C.rifa.hora ? ', ' + C.rifa.hora : '') + ', en vivo por ' + C.rifa.canal + ' ' + C.rifa.cuenta + '. ¡Mucha suerte!';
  }
  function wsp(l) { var n = l[0].whatsapp; return C.wsp(n.length === 9 ? '51' + n : n, mensaje(l)); }
  function deCompra(t) { return E.tickets.filter(function (x) { return x.compra === t.compra && x.estado !== 'anulado'; }); }
  function traer() { return D.tickets().then(function (l) { E.tickets = l; }); }

  function login(aviso) {
    caja.innerHTML = '<form class="card rf-login" novalidate><h1>Generador de tickets</h1><p>Solo para el equipo RUMBO. Entra con el mismo correo y contraseña del panel.</p>' +
      '<div class="campo"><label class="rf-label" for="e-correo">Correo</label><input class="form-input" id="e-correo" type="email" autocomplete="username"></div>' +
      '<div class="campo"><label class="rf-label" for="e-clave">Contraseña</label><input class="form-input" id="e-clave" type="password" autocomplete="current-password"></div>' +
      '<button class="btn btn-primary btn-lg btn-block" type="submit">Entrar</button><p class="rf-error" role="alert"' + (aviso ? '' : ' hidden') + '>' + esc(aviso || '') + '</p></form>';
    $('form', caja).onsubmit = function (e) {
      e.preventDefault();
      var b = $('button', this), err = $('.rf-error', this);
      ocupado(b, true); err.hidden = true;
      D.entrar($('#e-correo').value.trim(), $('#e-clave').value).then(abrirEquipo)
        .catch(function (x) { ocupado(b, false); err.hidden = false; err.textContent = x.message; });
    };
  }

  function abrirEquipo(yo) {
    E.yo = yo;
    return Promise.all([traer(), D.equipo().then(function (l) { E.equipo = l; }), D.promotores().then(function (l) { E.guardados = l; })]).then(function () {
      var coord = yo.es_coordinador || yo.es_admin;
      caja.innerHTML = '<div class="rf-cab"><h1>Tickets de la rifa</h1><span class="quien">' + esc(yo.nombre) + '</span><button class="btn btn-line btn-sm" type="button" id="salir">Salir</button></div>' +
        '<div class="rf-tabs"><button type="button" data-t="generar">Generar</button><button type="button" data-t="tickets">Base de datos</button><button type="button" data-t="importar">Importar</button>' + (coord ? '<button type="button" data-t="promotores">Promotores</button><button type="button" data-t="evento">Evento</button>' : '') + '</div><div id="eCuerpo"></div>';
      $('#salir').onclick = function () { D.salir().then(function () { E.yo = null; E.tickets = []; E.equipo = []; E.tab = 'generar'; login(); }); };
      $$('.rf-tabs button', caja).forEach(function (b) { b.onclick = function () { E.tab = b.dataset.t; pintarTab(); window.scrollTo(0, 0); }; });
      pintarTab();
    });
  }
  function pintarTab() {
    $$('.rf-tabs button', caja).forEach(function (b) { b.classList.toggle('on', b.dataset.t === E.tab); if (b.dataset.t === E.tab) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    ({ generar: vGenerar, tickets: vTickets, importar: vImportar, promotores: vPromotores, evento: vEvento })[E.tab]($('#eCuerpo'));
  }

  /* ---------- Generar ---------- */
  // Lista de promotores: integrantes activos del equipo (panel, Equipo)
  function promotores(elegido) {
    var l = E.equipo.map(function (m) { return m.nombre; });
    if (l.indexOf(elegido) < 0) l.push(elegido);
    return l.sort(function (a, b) { return a.localeCompare(b, 'es'); }).map(function (n) { return '<option value="' + esc(n) + '"' + (n === elegido ? ' selected' : '') + '>' + esc(n || 'Sin dato') + '</option>'; }).join('');
  }
  // La hoja dice "Sheyla": si solo una persona del equipo se llama así, se guarda su nombre completo
  function norma(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  function promotorDeHoja(x) {
    var b = norma(x), l = E.equipo.filter(function (m) { var n = norma(m.nombre); return b && (n === b || n.indexOf(b + ' ') === 0); });
    return l.length === 1 ? l[0].nombre : x;
  }
  // Área y primer número con los que empezó la rifa, por primer nombre. Lo que se guarda en la
  // pestaña Promotores (tabla rifa_promotores) reemplaza a esto.
  var INICIAL = {
    junior:   ['General & Finanzas', 10001], sheyla:   ['General', 20001],      lucerito: ['Marketing', 30001],
    breinner: ['Operaciones', 40001],        maria:    ['Operaciones', 50001],  blanca:   ['GdA', 60001],
    carla:    ['GdA', 70001],                delvick:  ['Growth', 80001],       maritza:  ['Growth', 90001],
    nhayelli: ['GHumana', 100001],           ana:      ['GHumana', 110001],     angelina: ['General', 120001],
    jeharet:  ['Operaciones', 130001],       alicia:   ['GdA', 140001],         mishelle: ['GdA', 150001]
  };
  function clave(promotor) { return norma(promotor).split(' ')[0]; }
  // [{ id, nombre, area, desde, hasta }]. El correlativo termina donde empieza el siguiente, o a los 10 000 números.
  function correlativos() {
    var l = E.equipo.map(function (m) {
      var g = (E.guardados || []).find(function (x) { return x.miembro_id === m.id; }), i = INICIAL[clave(m.nombre)] || ['', null];
      return { id: m.id, nombre: m.nombre, area: g ? g.area : i[0], desde: g ? g.desde : i[1] };
    });
    l.forEach(function (p) {
      p.hasta = p.desde && l.reduce(function (h, x) { return x.desde > p.desde ? Math.min(h, x.desde - 1) : h; }, p.desde + 9999);
    });
    return l;
  }
  function delPromotor(nombre) { return correlativos().find(function (p) { return norma(p.nombre) === norma(nombre); }) || { area: '', desde: null }; }
  // Ventas a su nombre. "Sheyla", como en la hoja, cuenta para Sheyla Campos.
  function ventasDe(promotor) { return E.tickets.filter(function (t) { return norma(promotorDeHoja(t.promotor)) === norma(promotor); }); }
  // Si no tiene un área, usa la de su última venta
  function areaDe(promotor) {
    var p = delPromotor(promotor), l = ventasDe(promotor).filter(function (t) { return t.area; });
    return p.area || (l.length ? l[l.length - 1].area : '');
  }
  // El que sigue al mayor de su correlativo. Lo vendido fuera de él no cuenta, y se saltan los ocupados.
  // Quien no tiene correlativo sigue a su última venta; sin ventas, 0: hay que escribirlo.
  function siguiente(promotor, cantidad) {
    var p = delPromotor(promotor), l = ventasDe(promotor).map(function (t) { return t.numero; }), usados = {}, n, i;
    if (p.desde) l = l.filter(function (x) { return x >= p.desde && x <= p.hasta; });
    if (!p.desde && !l.length) return 0;
    n = l.length ? Math.max.apply(null, l) + 1 : p.desde;
    E.tickets.forEach(function (t) { usados[t.numero] = 1; });
    for (i = 0; i < cantidad; i++) if (usados[n + i]) { n += i + 1; i = -1; }
    return n;
  }
  function duenoDe(numero) { // de quién es el correlativo donde cae un número
    return correlativos().find(function (p) { return p.desde && numero >= p.desde && numero <= p.hasta; });
  }
  function vGenerar(c) {
    c.innerHTML = '<div class="rf-gen"><form class="card" novalidate>' +
      '<div class="campo"><label class="rf-label" for="g-nom">Nombres</label><input class="form-input" id="g-nom" maxlength="80" autocomplete="off"></div>' +
      '<div class="campo"><label class="rf-label" for="g-ape">Apellidos</label><input class="form-input" id="g-ape" maxlength="80" autocomplete="off"></div>' +
      '<div class="grid2"><div class="campo"><label class="rf-label" for="g-wsp">Nro. de celular</label><input class="form-input" id="g-wsp" type="tel" inputmode="tel" maxlength="18" autocomplete="off" placeholder="987 654 321"></div>' +
      '<div class="campo"><label class="rf-label" for="g-red">Instagram o Facebook</label><input class="form-input" id="g-red" maxlength="80" autocomplete="off" placeholder="Opcional"></div></div>' +
      '<div class="campo"><label class="rf-label" for="g-can">Cantidad de tickets</label><div class="rf-cant"><button type="button" data-d="-1" aria-label="Quitar uno">−</button><input class="form-input" id="g-can" inputmode="numeric" value="1" maxlength="3"><button type="button" data-d="1" aria-label="Agregar uno">+</button></div></div>' +
      '<div class="campo"><label class="rf-label" for="g-pago">Transferencia</label><select class="form-select" id="g-pago"><option>YAPE</option><option>PLIN</option><option>EFECTIVO</option><option>BANCO</option><option value="">Aún no paga</option></select></div>' +
      '<div class="campo"><label class="rf-label" for="g-prom">Vendido por (promotor)</label><select class="form-select" id="g-prom">' + promotores(E.yo.nombre) + '</select></div>' +
      '<div class="campo"><label class="rf-label" for="g-fecha">Fecha de venta</label><input class="form-input" id="g-fecha" type="date" value="' + R.F.hoy() + '"></div>' +
      '<div class="campo"><label class="rf-label" for="g-desde">Número del ticket</label><input class="form-input" id="g-desde" inputmode="numeric" maxlength="6" autocomplete="off" aria-describedby="g-nota"><div class="ayuda" id="g-nota"></div></div>' +
      '<div class="rf-total"><span>Total</span><strong id="g-total"></strong></div>' +
      '<button class="btn btn-primary btn-lg btn-block" type="submit">Generar tickets</button><p class="rf-error" role="alert" hidden></p></form>' +
      '<div class="rf-vista" id="gVista"><div class="img"></div><p>Así se verá el ticket. <strong>El QR se crea solo</strong> al generarlo y es distinto para cada ticket.</p></div></div>';
    var f = $('form', c), reloj = null, turno = 0, propio = false; // propio: la persona escribió el número
    function cantidad() { return Math.max(1, Math.min(100, Number($('#g-can').value.replace(/\D/g, '')) || 1)); }
    function desde() { return Number($('#g-desde').value.replace(/\D/g, '')) || 0; }
    function ocupados() { var a = desde(), z = a + cantidad(); return E.tickets.filter(function (t) { return t.numero >= a && t.numero < z; }); }
    function yaOcupados(l) { return (l.length === 1 ? 'Ya está ocupado: ' : 'Ya están ocupados: ') + l.slice(0, 6).map(function (t) { return t.numero; }).join(', ') + (l.length > 6 ? ' y ' + (l.length - 6) + ' más' : '') + '.'; }
    function nota() {
      var l = ocupados(), a = desde(), n = cantidad(), e = $('#g-nota');
      var quien = R.primerNombre($('#g-prom').value), d = a && duenoDe(a);
      e.classList.toggle('mal', !a || l.length > 0);
      e.textContent = !a ? (delPromotor($('#g-prom').value).desde ? '' : quien + ' no tiene un correlativo. ') + 'Escribe el número del ticket.' : l.length ? yaOcupados(l) + ' Elige otro.' :
        (n > 1 ? 'Se crearán del ' + a + ' al ' + (a + n - 1) + '. ' : '') + (a === siguiente($('#g-prom').value, n) ? 'Es el que sigue en el correlativo de ' + quien + '. Puedes cambiarlo.' :
          d && d.nombre !== $('#g-prom').value ? 'Está libre, pero es del correlativo de ' + d.nombre + '.' : 'Está libre.');
    }
    function proponer() { if (!propio) $('#g-desde').value = siguiente($('#g-prom').value, cantidad()) || ''; }
    function refrescar() {
      proponer(); nota();
      $('#g-total').textContent = R.soles(cantidad() * C.rifa.precio);
      $('button[type=submit]', f).textContent = 'Generar ' + cuantos(cantidad());
      clearTimeout(reloj);
      reloj = setTimeout(function () {
        var img = $('#gVista .img'), mio = ++turno;
        if (!img) return;
        var t = { numero: desde() || '', nombre: ($('#g-nom').value.trim() + ' ' + $('#g-ape').value.trim()).trim() || 'Nombre del comprador', estado: 'muestra' };
        T.imagen(t, C.rifa, 'boleto').then(function (i) {
          if (mio !== turno || !document.contains(img)) return URL.revokeObjectURL(i.url);
          if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
          img.dataset.url = i.url; img.innerHTML = '<img src="' + i.url + '" alt="Vista previa del ticket">';
        });
      }, 250);
    }
    f.oninput = function (e) { if (e.target.id === 'g-desde') propio = true; if (e.target.id === 'g-prom') propio = false; refrescar(); };
    $$('[data-d]', f).forEach(function (b) { b.onclick = function () { $('#g-can').value = Math.max(1, Math.min(100, cantidad() + Number(b.dataset.d))); refrescar(); }; });
    f.onsubmit = function (e) {
      e.preventDefault();
      var err = $('.rf-error', f), b = $('button[type=submit]', f), pago = $('#g-pago').value;
      function mal(m) { err.hidden = false; err.textContent = m; }
      var tel = $('#g-wsp').value.replace(/\D/g, '');
      if ($('#g-nom').value.trim().length < 2) { mal('Escribe los nombres.'); return $('#g-nom').focus(); }
      if ($('#g-ape').value.trim().length < 2) { mal('Escribe los apellidos.'); return $('#g-ape').focus(); }
      if (!$('#g-prom').value.trim()) { mal('Elige quién vendió el ticket.'); return $('#g-prom').focus(); }
      if (tel && tel.length < 9) { mal('El celular debe tener 9 dígitos.'); return $('#g-wsp').focus(); }
      if (!desde()) { mal('Escribe el número del ticket.'); return $('#g-desde').focus(); }
      if (desde() + cantidad() - 1 > 999999) { mal('El número más alto permitido es 999999.'); return $('#g-desde').focus(); }
      if (ocupados().length) { mal(yaOcupados(ocupados()) + ' Elige otro número.'); return $('#g-desde').focus(); }
      err.hidden = true; ocupado(b, true);
      D.rpc('rifa_generar', { p: { nombres: $('#g-nom').value.trim(), apellidos: $('#g-ape').value.trim(), whatsapp: tel, red_social: $('#g-red').value.trim(), promotor: $('#g-prom').value.trim(), area: areaDe($('#g-prom').value), fecha_venta: $('#g-fecha').value, cantidad: cantidad(), estado: pago ? 'pagado' : 'pendiente', metodo_pago: pago, desde: desde() } })
        .then(function (l) {
          l.sort(function (a, b) { return a.numero - b.numero; });
          // Si falla la actualización de la lista, los tickets ya están creados: se muestran igual
          return traer().catch(function () { E.tickets = E.tickets.concat(l); }).then(function () { if (document.contains(f)) generado(c, l); });
        })
        .catch(function (x) { // si otra persona usó el número hace un momento, se propone el nuevo
          ocupado(b, false); mal(x.message);
          if (/ocupado/.test(x.message)) alDia();
        });
    };
    function alDia() {
      return traer().then(function () { if (!document.contains(f)) return; refrescar(); }).catch(function () { /* se valida al generar */ });
    }
    refrescar();
    alDia();
  }
  // Quién vendió. Si otra cuenta lo registró, también se dice.
  function registro(t) { return t.miembros ? t.miembros.nombre : t.creado_por && t.creado_por === E.yo.id ? E.yo.nombre : ''; }
  function vendedor(t) { var x = registro(t); return 'Vendido por <strong>' + esc(t.promotor || 'sin dato') + '</strong>' + (x ? '. Registrado con la cuenta de ' + esc(x) : ''); }
  var FORMAS = [['historia', 'Vertical'], ['boleto', 'Horizontal'], ['qr', 'Solo QR']];
  function icono(n) { return '<i class="ti ti-' + n + '" aria-hidden="true"></i> '; }
  function descargarVarios(l, formato, boton) {
    ocupado(boton, true);
    return l.reduce(function (p, x) { return p.then(function () { return descargar(completo(x), formato); }).then(function () { return l.length > 1 && new Promise(function (ok) { setTimeout(ok, 350); }); }); }, Promise.resolve())
      .then(function () { ocupado(boton, false); });
  }
  function generado(c, l) {
    var uno = l.length === 1, t = completo(l[0]), formato = 'historia', vuelta = 0, elegidos = l.slice(), MAX = 12;
    c.innerHTML = '<div class="rf-listo" role="status"><h2>' + (uno ? 'Ticket N° ' + T.numero(t.numero) + ' generado' : cuantos(l.length) + ' generados, del ' + T.numero(t.numero) + ' al ' + T.numero(l[l.length - 1].numero)) + '</h2><p>A nombre de ' + esc(t.nombre) + (t.estado === 'pendiente' ? '. El pago queda pendiente.' : '.') + '</p><p>' + vendedor(t) + '</p>' +
      '<div class="btns"><button class="btn btn-line" type="button" id="otro">Generar otro</button></div></div>' +
      '<div class="rf-herr"><div class="rf-vistas" role="group" aria-label="Formato del ticket">' + FORMAS.map(function (f) { return '<button type="button" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      (uno ? '' : '<button class="rf-todos" type="button" id="g-todos"></button>') + '</div>' +
      '<div class="rf-galeria">' + l.map(function (x, i) { return '<button class="rf-carta" type="button" data-i="' + i + '" aria-label="Ticket ' + T.numero(x.numero) + '"><span class="marco"><span class="img"></span><span class="marca">' + icono('check') + '</span></span><strong>N° ' + T.numero(x.numero) + '</strong></button>'; }).join('') + '</div>' +
      '<div class="rf-barra"><strong role="status" id="g-cuenta"></strong><div></div></div>';
    function barra() {
      var n = elegidos.length, b = $('.rf-barra > div', c);
      $$('.rf-carta', c).forEach(function (e) { e.setAttribute('aria-pressed', elegidos.indexOf(l[e.dataset.i]) >= 0); });
      if (!uno) $('#g-todos').textContent = n === l.length ? 'Quitar la selección' : 'Seleccionar los ' + l.length;
      $('#g-cuenta').textContent = !n ? 'Selecciona al menos uno' : n === 1 ? '1 seleccionado' : n + ' seleccionados';
      b.innerHTML = '<button class="btn" type="button" data-copiar>' + icono('copy') + (n > 1 ? 'Copiar juntos' : 'Copiar') + '</button><button class="btn" type="button" data-bajar>' + icono('download') + 'Descargar</button>' +
        (n ? '<a class="btn rf-wsp" ' + wsp(elegidos) + '>' : '<button class="btn rf-wsp" type="button">') + icono('brand-whatsapp') + 'Enviar por WhatsApp' + (n ? '</a>' : '</button>');
      $$('button', b).forEach(function (x) { x.disabled = !n; });
      $('[data-copiar]', b).onclick = function () {
        if (n > MAX) return R.toast('Se pueden copiar juntos hasta ' + MAX + ' tickets. Selecciona menos o usa Descargar.', 'error');
        C.copiar(elegidos.map(completo), formato, this);
      };
      $('[data-bajar]', b).onclick = function () { descargarVarios(elegidos, formato, this); };
    }
    function dibujar(f) {
      var mia = ++vuelta;
      formato = f;
      $$('[data-v]', c).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === f); });
      $('.rf-galeria', c).className = 'rf-galeria f-' + f;
      $$('.rf-carta .img', c).forEach(function (e) { e.className = 'img f-' + f; e.innerHTML = ''; });
      l.reduce(function (p, x, i) { return p.then(function () { var d = $('[data-i="' + i + '"] .img', c); return mia === vuelta && d && poner(d, completo(x), f); }); }, Promise.resolve()).catch(function (e) { R.toast(e.message, 'error'); });
    }
    $('#otro').onclick = function () { vGenerar(c); $('#g-nom').focus(); };
    $$('[data-v]', c).forEach(function (b) { b.onclick = function () { dibujar(b.dataset.v); }; });
    $$('.rf-carta', c).forEach(function (e) {
      e.onclick = function () {
        var x = l[e.dataset.i];
        elegidos = l.filter(function (y) { return (y === x) !== (elegidos.indexOf(y) >= 0); }); // cambia solo el tocado y conserva el orden
        barra();
      };
    });
    if (!uno) $('#g-todos').onclick = function () { elegidos = elegidos.length === l.length ? [] : l.slice(); barra(); };
    barra();
    dibujar(formato);
    window.scrollTo(0, 0);
  }

  /* ---------- Lista de tickets ---------- */
  function fecha(f) { return String(f || '').slice(0, 10).split('-').reverse().join('/'); }
  function vTickets(c) {
    c.innerHTML = '<div class="rf-kpis"></div><div class="rf-filtros"><input class="form-input" id="t-q" type="search" placeholder="Buscar por orden, nombre, celular o promotor" aria-label="Buscar tickets">' +
      '<select class="form-select" id="t-e" aria-label="Estado"><option value="">Todos los estados</option><option value="pagado">Pagados</option><option value="pendiente">Pago pendiente</option><option value="anulado">Anulados</option></select>' +
      '<button class="btn btn-line" type="button" id="t-csv"><i class="ti ti-table-export" aria-hidden="true"></i> Exportar</button>' + (E.yo.es_coordinador || E.yo.es_admin ? '<button class="btn btn-line rf-borrar" type="button" id="t-del"><i class="ti ti-trash" aria-hidden="true"></i> Eliminar</button>' : '') + '</div><div class="rf-sel" hidden></div><div class="rf-tabla-w"></div>';
    var sel = null; // números marcados para eliminar; null: sin seleccionar
    function lista() {
      var b = norma($('#t-q').value.trim()), e = $('#t-e').value;
      return E.tickets.filter(function (t) { return (!e || t.estado === e) && (!b || norma(T.numero(t.numero) + ' ' + t.nombres + ' ' + t.apellidos + ' ' + t.whatsapp + ' ' + t.promotor + ' ' + t.area).indexOf(b) >= 0); });
    }
    function kpis() {
      var pag = E.tickets.filter(function (t) { return t.estado === 'pagado'; }).length, pen = E.tickets.filter(function (t) { return t.estado === 'pendiente'; }).length;
      $('.rf-kpis', c).innerHTML = '<div><strong>' + pag + '</strong>pagados</div><div><strong>' + pen + '</strong>por cobrar</div><div><strong>' + R.soles(pag * C.rifa.precio) + '</strong>recaudado</div>';
    }
    function pintar() {
      var l = lista(), max = 200;
      kpis();
      barra(l);
      $('.rf-tabla-w', c).innerHTML = !l.length ? '<div class="rf-vacio">' + (E.tickets.length ? 'Ningún ticket coincide con la búsqueda.' : 'Todavía no hay tickets. Crea el primero en Generar.') + '</div>' :
        '<table class="rf-tabla' + (sel ? ' eligiendo' : '') + '"><thead><tr>' + (sel ? '<th class="c-sel"></th>' : '') + '<th>Promotor</th><th class="c-pc">Área</th><th class="c-pc">Fecha venta</th><th>Orden</th><th>Apellidos</th><th>Nombres</th><th class="c-pc">Nro cel</th><th class="c-pc c-red">Instagram/Facebook</th><th class="c-pc">Transferencia</th><th>Estado</th>' + (sel ? '' : '<th></th>') + '</tr></thead><tbody>' + l.slice(0, max).map(function (t) {
          return '<tr data-n="' + t.numero + '"' + (sel && sel[t.numero] ? ' class="marcada"' : '') + '>' + (sel ? '<td class="c-sel"><input type="checkbox" aria-label="Elegir el ticket ' + T.numero(t.numero) + '"' + (sel[t.numero] ? ' checked' : '') + '></td>' : '') + '<td class="c-prom"><span class="solo-cel">Vendido por </span>' + esc(t.promotor) + '</td><td class="c-pc">' + esc(t.area) + '</td><td class="c-pc">' + fecha(t.fecha_venta) + '</td><td class="n">' + T.numero(t.numero) + '</td><td class="c-ape">' + esc(t.apellidos) + '</td><td class="c-nom">' + esc(t.nombres) + '</td><td class="c-pc">' + esc(t.whatsapp) + '</td><td class="c-pc c-red">' + esc(t.red_social) + '</td><td class="c-pc">' + esc(t.metodo_pago) + '</td>' +
            (sel ? '<td class="c-estado"><span class="rf-chip ' + t.estado + '">' + ESTADO[t.estado] + '</span></td></tr>' : '<td class="c-estado"><select class="form-select" aria-label="Estado del ticket ' + T.numero(t.numero) + '">' + [['pagado', 'Pagado'], ['pendiente', 'Pendiente'], ['anulado', 'Anulado']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === t.estado ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></td>' +
            '<td class="c-acc"><div class="rf-acc"><button type="button" data-a="ver" aria-label="Ver ticket y QR" title="Ver ticket y QR"><i class="ti ti-qrcode" aria-hidden="true"></i></button><button type="button" data-a="editar" aria-label="Corregir datos" title="Corregir datos"><i class="ti ti-pencil" aria-hidden="true"></i></button>' +
            (t.estado !== 'anulado' ? '<a ' + wsp(deCompra(t)) + ' aria-label="Enviar por WhatsApp" title="Enviar por WhatsApp"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i></a>' : '') + '</div></td></tr>');
        }).join('') + '</tbody></table>' + (l.length > max ? '<div class="rf-vacio">Se muestran los primeros ' + max + ' de ' + l.length + '. Usa el buscador para ver los demás.</div>' : '');
    }
    // Barra que aparece al tocar Eliminar
    function elegidos() { return E.tickets.filter(function (t) { return sel && sel[t.numero]; }); }
    function barra(l) {
      var b = $('.rf-sel', c), n = elegidos().length, todos = l.length > 0 && l.every(function (t) { return sel && sel[t.numero]; });
      b.hidden = !sel;
      if ($('#t-del')) $('#t-del').disabled = !!sel;
      if (!sel) return;
      b.innerHTML = '<strong role="status">' + (n ? cuantos(n) + (n === 1 ? ' elegido' : ' elegidos') : 'Marca los tickets que quieres eliminar') + '</strong>' +
        '<button class="btn btn-line btn-sm" type="button" data-s="todos"' + (l.length ? '' : ' disabled') + '>' + (todos ? 'Quitar todos' : 'Elegir los ' + l.length + ' de la lista') + '</button>' +
        '<button class="btn btn-line btn-sm" type="button" data-s="salir">Cancelar</button><button class="btn btn-sm rf-rojo" type="button" data-s="borrar"' + (n ? '' : ' disabled') + '>Eliminar' + (n ? ' ' + n : '') + '</button>';
      $('[data-s=todos]', b).onclick = function () { l.forEach(function (t) { if (todos) delete sel[t.numero]; else sel[t.numero] = 1; }); pintar(); };
      $('[data-s=salir]', b).onclick = function () { sel = null; pintar(); };
      $('[data-s=borrar]', b).onclick = confirmar;
    }
    function confirmar() {
      var l = elegidos(), max = 8, pag = l.filter(function (t) { return t.estado === 'pagado'; }).length;
      var d = dialogo('<form novalidate><h2>¿Eliminar ' + cuantos(l.length) + '?</h2><ul class="rf-lista">' + l.slice(0, max).map(function (t) { return '<li><strong>' + T.numero(t.numero) + '</strong> ' + esc(t.nombres + ' ' + t.apellidos) + '</li>'; }).join('') + (l.length > max ? '<li>y ' + (l.length - max) + ' más</li>' : '') + '</ul>' +
        '<p class="rf-ayuda">' + (pag ? '<strong>' + (pag === 1 ? 'Hay 1 ticket pagado' : 'Hay ' + pag + ' tickets pagados') + ' en la selección.</strong> ' : '') + 'Se borran para siempre y su QR deja de funcionar. Si solo quieres dejarlos sin efecto, cámbialos a Anulado.</p>' +
        '<p class="rf-error" role="alert" hidden></p><div class="btns"><button class="btn btn-line" type="button" data-cerrar autofocus>Cancelar</button><button class="btn rf-rojo" type="submit">Sí, eliminar ' + (l.length === 1 ? 'el ticket' : 'los ' + l.length) + '</button></div></form>');
      $('form', d).onsubmit = function (e) {
        e.preventDefault();
        var b = $('[type=submit]', d), err = $('.rf-error', d);
        err.hidden = true; ocupado(b, true);
        D.rpc('rifa_eliminar', { p_numeros: l.map(function (t) { return t.numero; }) }).then(function (n) {
          E.tickets = E.tickets.filter(function (t) { return l.indexOf(t) < 0; });
          sel = null; d.close(); pintar();
          R.toast(n === 1 ? '1 ticket eliminado.' : n + ' tickets eliminados.');
        }).catch(function (x) { ocupado(b, false); err.hidden = false; err.textContent = x.message; });
      };
    }
    function de(el) { var n = Number(el.closest('tr').dataset.n); return E.tickets.find(function (t) { return t.numero === n; }); }
    $('#t-q').oninput = $('#t-e').onchange = pintar;
    $('.rf-tabla-w', c).onchange = function (e) {
      var s = e.target, t = de(s), antes = t.estado;
      if (sel) return; // las casillas se atienden en onclick
      s.disabled = true;
      D.cambiar(t, { estado: s.value }).then(function () { t.estado = s.value; pintar(); R.toast('Ticket ' + T.numero(t.numero) + ': ' + ESTADO[t.estado].toLowerCase()); })
        .catch(function (x) { s.value = antes; s.disabled = false; R.toast(x.message, 'error'); });
    };
    $('.rf-tabla-w', c).onclick = function (e) {
      var b = e.target.closest('[data-a]'), f = sel && e.target.closest('tr[data-n]');
      if (f) { // toda la fila marca o desmarca
        var n = f.dataset.n, caja = $('input', f);
        if (sel[n]) delete sel[n]; else sel[n] = 1;
        caja.checked = !!sel[n]; f.classList.toggle('marcada', !!sel[n]);
        return barra(lista());
      }
      if (b) (b.dataset.a === 'ver' ? verTicket : editarTicket)(de(b), pintar);
    };
    $('#t-csv').onclick = function () {
      function celda(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; } // evita fórmulas al abrir en Excel
      var filas = [['PROMOTOR', 'ÁREA', 'FECHA VENTA', 'ORDEN', 'APELLIDOS', 'NOMBRES', 'NRO CEL', 'INSTAGRAM/FACEBOOK', 'TRANSFERENCIA', 'ESTADO', 'REGISTRADO POR']].concat(lista().map(function (t) {
        return [t.promotor, t.area, fecha(t.fecha_venta), T.numero(t.numero), t.apellidos, t.nombres, t.whatsapp, t.red_social, t.metodo_pago, ESTADO[t.estado], registro(t)];
      }));
      bajar({ url: URL.createObjectURL(new Blob(['\ufeff' + filas.map(function (f) { return f.map(celda).join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' })) }, 'tickets-rifa-rumbo.csv');
    };
    if ($('#t-del')) $('#t-del').onclick = function () { sel = {}; pintar(); };
    pintar();
    traer().then(function () { if ($('#t-q')) pintar(); }).catch(function (e) { R.toast(e.message, 'error'); });
  }

  function dialogo(html) {
    var d = document.createElement('dialog');
    d.className = 'rf-modal'; d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('close', function () { d.remove(); });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-cerrar]')) d.close(); });
    d.showModal();
    return d;
  }
  function verTicket(t) {
    var formato = 'historia', d = dialogo('<div class="rf-ver"><div class="vista"><div class="img"></div></div><div class="datos"><div class="tit"><div><h2>Ticket N° ' + T.numero(t.numero) + '</h2><p>Vendido por <strong>' + esc(t.promotor || 'sin dato') + '</strong></p></div>' +
      '<button class="rf-x" type="button" data-cerrar aria-label="Cerrar">' + icono('x') + '</button></div><fieldset><legend>Elige el formato</legend>' +
      [['historia', 'Ticket vertical', 'Para historias y estados', 'rectangle-vertical'], ['boleto', 'Ticket horizontal', 'Para chats y correos', 'rectangle'], ['qr', 'Solo el QR', 'Para validar el ticket', 'qrcode']].map(function (f) {
        return '<label class="rf-op"><input type="radio" name="formato" value="' + f[0] + '"' + (f[0] === formato ? ' checked' : '') + '><span class="ic">' + icono(f[3]) + '</span><span><strong>' + f[1] + '</strong><small>' + f[2] + '</small></span><span class="ok">' + icono('check') + '</span></label>';
      }).join('') + '</fieldset></div></div><div class="rf-pie"><button class="btn" type="button" data-copiar>' + icono('copy') + 'Copiar</button><button class="btn" type="button" data-bajar>' + icono('download') + 'Descargar</button>' +
      (t.estado !== 'anulado' ? '<a class="btn rf-wsp" ' + wsp([t]) + '>' + icono('brand-whatsapp') + 'Enviar por WhatsApp</a>' : '') + '</div>');
    d.classList.add('rf-ventana');
    function dibujar(f) {
      var img = $('.img', d);
      formato = f; img.className = 'img f-' + f; img.innerHTML = '';
      poner(img, completo(t), f).catch(function (e) { R.toast(e.message, 'error'); });
    }
    $('fieldset', d).onchange = function (e) { dibujar(e.target.value); };
    dibujar(formato);
    $('[data-copiar]', d).onclick = function () { C.copiar(completo(t), formato, this); };
    $('[data-bajar]', d).onclick = function () { descargarVarios([t], formato, this); };
  }
  function editarTicket(t, listo) {
    var coord = E.yo.es_coordinador || E.yo.es_admin;
    var d = dialogo('<form novalidate><h2>Corregir ticket N° ' + T.numero(t.numero) + '</h2>' +
      (coord ? '<div class="campo"><label class="rf-label" for="m-numero">Número del ticket</label><input class="form-input" id="m-numero" inputmode="numeric" maxlength="6" autocomplete="off" value="' + t.numero + '"><div class="ayuda">Si lo cambias, el QR sigue siendo el mismo. Vuelve a enviar la imagen, porque la anterior tiene el número viejo.</div></div>' : '') + '<div class="rf-campos">' + [['nombres', 'Nombres'], ['apellidos', 'Apellidos'], ['whatsapp', 'Nro. de celular'], ['red_social', 'Instagram o Facebook'], ['promotor', 'Vendido por (promotor)'], ['area', 'Área'], ['fecha_venta', 'Fecha de venta'], ['metodo_pago', 'Transferencia']].map(function (x) {
      if (x[0] === 'promotor') return '<div class="campo"><label class="rf-label" for="m-promotor">' + x[1] + '</label><select class="form-select" id="m-promotor">' + promotores(t.promotor) + '</select></div>';
      return '<div class="campo"><label class="rf-label" for="m-' + x[0] + '">' + x[1] + '</label><input class="form-input" id="m-' + x[0] + '" maxlength="' + (x[0] === 'metodo_pago' ? 40 : 80) + '"' + (x[0] === 'fecha_venta' ? ' type="date"' : '') + ' value="' + esc(t[x[0]]) + '"></div>';
    }).join('') + '</div><p class="rf-error" role="alert" hidden></p><div class="btns"><button class="btn btn-primary" type="submit">Guardar</button><button class="btn btn-line" type="button" data-cerrar>Cancelar</button></div></form>');
    $('#m-promotor').onchange = function () { $('#m-area').value = areaDe(this.value) || $('#m-area').value; };
    $('form', d).onsubmit = function (e) {
      e.preventDefault();
      var n = { nombres: $('#m-nombres').value.trim(), apellidos: $('#m-apellidos').value.trim(), whatsapp: $('#m-whatsapp').value.replace(/\D/g, ''), red_social: $('#m-red_social').value.trim(), promotor: $('#m-promotor').value.trim(), area: $('#m-area').value.trim(), fecha_venta: $('#m-fecha_venta').value || t.fecha_venta, metodo_pago: $('#m-metodo_pago').value.trim() };
      var err = $('.rf-error', d), m = n.nombres.length < 2 ? 'Escribe los nombres.' : n.apellidos.length < 2 ? 'Escribe los apellidos.' : n.whatsapp && n.whatsapp.length < 9 ? 'El celular debe tener 9 dígitos.' : '';
      var num = coord ? Number($('#m-numero').value.replace(/\D/g, '')) : t.numero, b = $('[type=submit]', d);
      if (!m && !num) m = 'Escribe el número del ticket.';
      if (!m && num !== t.numero && E.tickets.some(function (x) { return x.numero === num; })) m = 'El número ' + num + ' ya está ocupado.';
      err.hidden = !m; err.textContent = m;
      if (m) return;
      ocupado(b, true);
      // Primero el número: si está ocupado, no se guarda nada
      (num === t.numero ? Promise.resolve() : D.rpc('rifa_renumerar', { p_de: t.numero, p_a: num }).then(function () {
        t.numero = num; $('h2', d).textContent = 'Corregir ticket N° ' + num;
        E.tickets.sort(function (x, y) { return x.numero - y.numero; });
        listo();
      })).then(function () { return D.cambiar(t, n); }).then(function () { Object.assign(t, n); d.close(); listo(); R.toast('Datos guardados'); })
        .catch(function (x) { ocupado(b, false); err.hidden = false; err.textContent = x.message; });
    };
  }

  /* ---------- Importar la hoja de ventas ---------- */
  var COLS = ['promotor', 'area', 'fecha_venta', 'numero', 'apellidos', 'nombres', 'whatsapp', 'red_social', 'metodo_pago'];
  var TITULOS = { promotor: 'promotor', area: 'area', 'fecha venta': 'fecha_venta', orden: 'numero', apellidos: 'apellidos', nombres: 'nombres', 'nro cel': 'whatsapp', 'instagram/facebook': 'red_social', transferencia: 'metodo_pago' };
  function leerHoja(texto) {
    var orden = COLS, filas = [], malas = [], vistos = {};
    // Una celda con saltos de línea llega entre comillas: se une antes de separar filas
    texto = texto.replace(/(^|\t)"((?:[^"]|"")*)"(?=\t|\r?\n|$)/g, function (_, a, b) { return a + b.replace(/""/g, '"').replace(/\s*\r?\n\s*/g, ' '); });
    texto.split(/\r?\n/).forEach(function (l, i) {
      if (!l.trim()) return;
      var c = l.split(l.indexOf('\t') >= 0 ? '\t' : ';').map(function (x) { return x.trim(); });
      var t = c.map(function (x) { return TITULOS[x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ')]; });
      if (t.indexOf('numero') >= 0 && t.indexOf('nombres') >= 0) { orden = t; return; }   // fila de títulos
      var f = {};
      COLS.forEach(function (k) { f[k] = ''; });
      orden.forEach(function (k, j) { if (k) f[k] = c[j] || ''; });
      if (!f.nombres && !f.apellidos) return;                                             // número libre, aún sin vender
      var n = f.numero.replace(/[^0-9]/g, ''), d = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/.exec(f.fecha_venta), e = '';
      f.numero = Number(n); f.whatsapp = f.whatsapp.replace(/\D/g, ''); f.promotor = promotorDeHoja(f.promotor); f.area = f.area || areaDe(f.promotor);
      if (!n || n.length > 6 || !f.numero) e = 'el orden no es un número válido';
      else if (vistos[f.numero]) e = 'el orden ' + f.numero + ' está repetido';
      else if (!f.nombres || !f.apellidos) e = 'falta el nombre o el apellido';
      else if (f.fecha_venta) {
        var iso = d ? (d[3].length === 2 ? '20' + d[3] : d[3]) + '-' + d[2].padStart(2, '0') + '-' + d[1].padStart(2, '0') : '';
        var real = iso && new Date(iso + 'T12:00:00Z');
        if (!real || isNaN(real) || real.toISOString().slice(0, 10) !== iso) e = 'la fecha debe ser día/mes/año'; else f.fecha_venta = iso;
      }
      vistos[f.numero] = 1;
      if (e) malas.push('Fila ' + (i + 1) + ': ' + e); else filas.push(f);
    });
    return { filas: filas, malas: malas };
  }
  function vImportar(c) {
    c.innerHTML = '<form class="rf-importar" novalidate><h2>Pasa las ventas de tu hoja</h2><p>Selecciona las filas en Google Sheets o Excel, cópialas y pégalas aquí. Cada fila se vuelve un ticket con su QR y conserva su número de orden.</p>' +
      '<p class="cols">Promotor, Área, Fecha venta, Orden, Apellidos, Nombres, Nro cel, Instagram/Facebook, Transferencia</p>' +
      '<label class="rf-label" for="i-txt">Filas copiadas</label><textarea class="form-textarea" id="i-txt" rows="9" spellcheck="false" placeholder="Pega aquí"></textarea>' +
      '<div id="i-res" role="status"></div><button class="btn btn-primary btn-lg" type="submit" disabled>Crear tickets</button><p class="rf-error" role="alert" hidden></p></form>';
    var listas = [], b = $('button[type=submit]', c), err = $('.rf-error', c);
    $('#i-txt').oninput = function () {
      var r = leerHoja(this.value), hay = {};
      E.tickets.forEach(function (t) { hay[t.numero] = 1; });
      listas = r.filas.filter(function (f) { return !hay[f.numero]; });
      var ya = r.filas.length - listas.length;
      err.hidden = true;
      $('#i-res').innerHTML = !this.value.trim() ? '' : '<p><strong>' + cuantos(listas.length) + (listas.length === 1 ? ' nuevo' : ' nuevos') + '</strong>' + (ya ? '. ' + ya + (ya === 1 ? ' ya estaba en la base y no se toca' : ' ya estaban en la base y no se tocan') : '') + '.</p>' +
        (listas.length ? '<div class="rf-tabla-w"><table class="rf-tabla fija"><thead><tr><th>Orden</th><th>Apellidos</th><th>Nombres</th><th>Nro cel</th><th>Transferencia</th><th>Promotor</th></tr></thead><tbody>' + listas.slice(0, 5).map(function (f) {
          return '<tr><td class="n">' + T.numero(f.numero) + '</td><td>' + esc(f.apellidos) + '</td><td>' + esc(f.nombres) + '</td><td>' + esc(f.whatsapp) + '</td><td>' + esc(f.metodo_pago || 'Pendiente') + '</td><td>' + esc(f.promotor) + '</td></tr>';
        }).join('') + '</tbody></table></div>' + (listas.length > 5 ? '<p>Y ' + (listas.length - 5) + ' más.</p>' : '') : '') +
        (r.malas.length ? '<div class="alert alert-y"><div><strong>Estas filas no se importarán:</strong><br>' + r.malas.slice(0, 8).map(esc).join('<br>') + (r.malas.length > 8 ? '<br>Y ' + (r.malas.length - 8) + ' más.' : '') + '</div></div>' : '');
      b.disabled = !listas.length; b.textContent = listas.length ? 'Crear ' + cuantos(listas.length) : 'Crear tickets';
    };
    $('form', c).onsubmit = function (e) {
      e.preventDefault();
      if (!listas.length) return;
      ocupado(b, true); err.hidden = true;
      D.rpc('rifa_importar', { p: listas }).then(function (l) {
        return traer().catch(function () { E.tickets = E.tickets.concat(l).sort(function (x, y) { return x.numero - y.numero; }); }).then(function () {
          R.toast(cuantos(l.length) + (l.length === 1 ? ' creado con su QR' : ' creados, cada uno con su QR'));
          E.tab = 'tickets'; pintarTab(); window.scrollTo(0, 0);
        });
      }).catch(function (x) { ocupado(b, false); err.hidden = false; err.textContent = x.message; });
    };
  }

  /* ---------- Evento ---------- */
  /* ---------- Correlativo y área de cada promotor ---------- */
  function vPromotores(c) {
    function pintar() {
      var l = correlativos().sort(function (a, b) { return (a.desde || 1e7) - (b.desde || 1e7) || a.nombre.localeCompare(b.nombre, 'es'); });
      var libre = l.reduce(function (h, p) { return Math.max(h, p.desde || 0); }, 0);
      libre = Math.floor((libre + 9999) / 10000) * 10000 + 1; // la siguiente decena de mil
      var areas = l.map(function (p) { return p.area; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
      c.innerHTML = '<form class="rf-proms" novalidate><h2>Correlativo de cada promotor</h2><p>El número que se propone al generar sigue al mayor de su correlativo. Los cambios valen para los tickets nuevos: los ya vendidos no cambian.</p>' +
        (E.guardados ? '' : '<div class="alert alert-r">Para guardar cambios aquí falta ejecutar 06_rifa_promotores.sql en Supabase. Mientras tanto se usa esta tabla.</div>') +
        '<div class="rf-prom cab" aria-hidden="true"><span>Promotor</span><span>Primer número</span><span>Área</span><span>Siguiente</span></div>' +
        l.map(function (p) {
          var sig = siguiente(p.nombre, 1);
          return '<div class="rf-prom" data-id="' + esc(p.id) + '"><strong>' + esc(p.nombre) + '</strong>' +
            '<label><span>Primer número</span><input class="form-input" data-k="desde" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="Primer número de ' + esc(p.nombre) + '" placeholder="Ninguno" value="' + (p.desde || '') + '"></label>' +
            '<label><span>Área</span><input class="form-input" data-k="area" list="p-areas" maxlength="80" autocomplete="off" aria-label="Área de ' + esc(p.nombre) + '" value="' + esc(p.area) + '"></label>' +
            '<div class="sig"><span>Siguiente </span>' + (sig || 'Ninguno') + '</div></div>';
        }).join('') + '<datalist id="p-areas">' + areas.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist>' +
        '<p class="nota">Para un promotor nuevo está libre desde el ' + libre + '. Aquí salen los integrantes activos: se agregan o se desactivan en el <a href="panel.html">panel</a>, en Equipo.</p>' +
        '<button class="btn btn-primary btn-lg" type="submit"' + (E.guardados ? '' : ' disabled') + '>Guardar cambios</button><p class="rf-error" role="alert" hidden></p></form>';
      $('form', c).onsubmit = guardar;
    }
    function guardar(e) {
      e.preventDefault();
      var b = $('button[type=submit]', c), err = $('.rf-error', c), vistos = {}, m = '';
      var p = $$('.rf-prom[data-id]', c).map(function (f) {
        var i = $('[data-k=desde]', f), x = i.value.trim(), n = /^\d+$/.test(x) ? Number(x) : 0, quien = $('strong', f).textContent;
        i.removeAttribute('aria-invalid');
        var mal = x && !n ? 'El primer número de ' + quien + ' no es válido.' : n && vistos[n] ? vistos[n] + ' y ' + quien + ' tienen el mismo primer número.' : '';
        if (mal) i.setAttribute('aria-invalid', 'true');
        m = m || mal; if (n) vistos[n] = quien;
        return { miembro_id: f.dataset.id, area: $('[data-k=area]', f).value.trim(), desde: n || null };
      });
      err.hidden = !m; err.textContent = m;
      if (m) return;
      ocupado(b, true);
      D.rpc('rifa_guardar_promotores', { p: p }).then(function () { E.guardados = p; if (document.contains(b)) pintar(); R.toast('Correlativos guardados.'); })
        .catch(function (x) { ocupado(b, false); err.hidden = false; err.textContent = x.message; });
    }
    pintar();
  }

  function vEvento(c) {
    c.innerHTML = '<form class="rf-evento" novalidate><div class="grid2"><div class="campo"><label class="rf-label" for="v-fecha">Fecha del sorteo</label><input class="form-input" id="v-fecha" type="date" value="' + esc(C.rifa.fecha) + '"></div>' +
      '<div class="campo"><label class="rf-label" for="v-hora">Hora</label><input class="form-input" id="v-hora" maxlength="20" placeholder="8:00 p. m." value="' + esc(C.rifa.hora) + '"></div></div>' +
      '<div class="campo"><label class="rf-label" for="v-precio">Aporte por ticket (S/)</label><input class="form-input" id="v-precio" inputmode="decimal" value="' + esc(C.rifa.precio) + '"></div>' +
      '<h2>Tickets ganadores</h2><p>Complétalo después del sorteo. El número y el nombre corto aparecen en la web, y quien busque ese ticket verá que ganó.</p>' +
      C.rifa.premios.map(function (p) { return '<div class="campo"><label class="rf-label" for="v-g' + p.puesto + '">' + esc(T.premio(p) + ': ' + p.nombre) + '</label><input class="form-input" id="v-g' + p.puesto + '" inputmode="numeric" maxlength="6" placeholder="Número ganador" value="' + (p.ganador ? T.numero(p.ganador) : '') + '"></div>'; }).join('') +
      '<button class="btn btn-primary btn-lg" type="submit">Guardar cambios</button><p class="rf-error" role="alert" hidden></p></form>';
    $('form', c).onsubmit = function (e) {
      e.preventDefault();
      var b = $('button', this), err = $('.rf-error', this), g = {}, precio = Number($('#v-precio').value.replace(',', '.'));
      if (!$('#v-fecha').value || !(precio > 0)) { err.hidden = false; err.textContent = 'Revisa la fecha y el aporte.'; return; }
      C.rifa.premios.forEach(function (p) { g[p.puesto] = Number($('#v-g' + p.puesto).value.replace(/\D/g, '')) || null; });
      var nums = Object.keys(g).map(function (k) { return g[k]; }).filter(Boolean);
      if (nums.some(function (n, i) { return nums.indexOf(n) !== i; })) { err.hidden = false; err.textContent = 'Un mismo ticket aparece en dos premios. Revisa los números.'; return; }
      err.hidden = true; ocupado(b, true);
      D.rpc('rifa_guardar_evento', { p: { fecha: $('#v-fecha').value, hora: $('#v-hora').value.trim(), precio: precio, ganadores: g } })
        .then(C.cargarEvento).then(function () { R.toast('Cambios guardados. Ya se ven en la web y en los tickets.'); })
        .catch(function (x) { err.hidden = false; err.textContent = x.message; }).then(function () { ocupado(b, false); });
    };
  }

  /* =================================================================
     Arranque
     ================================================================= */
  $('#bannerDemo').hidden = !R.demo;
  if (!R.demo && !db) { caja.innerHTML = '<div class="alert alert-r">No pudimos conectar con la base de datos. Revisa tu internet y vuelve a cargar la página.</div>'; return; }
  C.cargarEvento().catch(function (e) { console.warn('Rifa:', e.message); }).then(function () { return D.sesion(); })
    .then(function (yo) { return yo ? abrirEquipo(yo) : login(); }).catch(function (e) { login(e.message); });
})();
