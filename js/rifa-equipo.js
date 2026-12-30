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

  // null si la tabla o la función todavía no existe en Supabase
  function opcional(p, nombre) {
    return p.then(function (r) {
      if (r.error && nombre.test(r.error.message)) return null;
      if (r.error) throw new Error(falla(r.error.message));
      return r.data;
    });
  }
  // { yo, gente }. Sin acceso: { yo: null }. null: falta 07_rifa_configuracion.sql
  function acceso() {
    return db.rpc('rifa_equipo').then(function (r) {
      if (r.error && /rifa_equipo/.test(r.error.message)) return null;
      if (r.error) throw new Error(falla(r.error.message));
      return r.data || { yo: null, gente: [] };
    });
  }

  // Lo que el equipo hace en la base de datos. Supabase exige una sesión activa.
  if (db) Object.assign(D, {
    rpc: function (n, p) { return q(db.rpc(n, p || {})); },
    // Todas las personas del panel, activas o no: [{ id, nombre, activo }]
    equipo: function () {
      return acceso().then(function (a) {
        return a ? a.gente : q(db.from('miembros').select('id, nombre, activo').eq('activo', true).order('orden').order('nombre'));
      });
    },
    promotores: function () { return opcional(db.from('rifa_promotores').select('*'), /rifa_promotores/); },
    // null: todavía no se ejecutó 07_rifa_configuracion.sql
    ajustes: function () { return opcional(db.from('rifa_ajustes').select('areas, pagos, mensaje').maybeSingle(), /rifa_ajustes/); },
    sesion: function () { return db.auth.getSession().then(function (r) { return r.data.session ? D.yo(r.data.session.user) : null; }); },
    entrar: function (correo, clave) {
      return q(db.auth.signInWithPassword({ email: correo, password: clave })).then(function (d) { return D.yo(d.user); })
        .then(function (yo) { if (!yo) throw new Error('Tu usuario no tiene acceso a la rifa. Pide a coordinación que te marque como promotor.'); return yo; });
    },
    // Entran los integrantes activos y los promotores de la rifa, aunque estén inactivos en el panel
    yo: function (u) {
      return acceso().then(function (a) {
        return a ? a.yo : q(db.from('miembros').select('id, nombre, es_coordinador, es_admin').eq('user_id', u.id).eq('activo', true).maybeSingle());
      });
    },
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
  var E = { yo: null, tab: 'generar', tickets: [], equipo: [], guardados: [], ajustes: null };
  function coordina() { return !!(E.yo.es_coordinador || E.yo.es_admin); }
  var caja = $('#vistaEquipo');

  function completo(t) { return Object.assign({}, t, { nombre: T.nombre(t.nombres + ' ' + t.apellidos) }); }
  // Sin emojis: WhatsApp Web los mostraba como un signo de interrogación. Se cambia en Configuración.
  var MENSAJE = 'Hola {nombre}, gracias por apoyar a RUMBO.\n\n{tickets}\nMira y descarga aquí: {enlace}\n\nEl sorteo es el {sorteo}, en vivo por {canal}. ¡Mucha suerte!';
  function mensaje(l, plantilla) {
    var uno = l.length === 1, v = {
      nombre: T.nombre(l[0].nombres).split(' ')[0],
      tickets: uno ? 'Tu ticket es el N° ' + T.numero(l[0].numero) + '.' : 'Tus tickets son: ' + l.map(function (t) { return T.numero(t.numero); }).join(', ') + '.',
      enlace: T.SITIO + '?t=' + (uno ? l[0].codigo : l[0].compra),
      sorteo: T.fechaLarga(C.rifa.fecha).toLowerCase() + (C.rifa.hora ? ', ' + C.rifa.hora : ''),
      canal: C.rifa.canal + ' ' + C.rifa.cuenta
    };
    return (plantilla || (E.ajustes && E.ajustes.mensaje) || MENSAJE).replace(/\{(nombre|tickets|enlace|sorteo|canal)\}/g, function (_, k) { return v[k]; });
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
    return Promise.all([traer(), D.equipo().then(function (l) { E.equipo = l; }), D.promotores().then(function (l) { E.guardados = l; }), D.ajustes().then(function (a) { E.ajustes = a; })]).then(function () {
      var coord = coordina();
      caja.innerHTML = '<div class="rf-cab"><h1>Tickets de la rifa</h1><span class="quien">' + esc(yo.nombre) + '</span>' + (coord ? '<button class="rf-ajustes" type="button" data-t="config" aria-label="Configuración" title="Configuración">' + icono('settings') + '</button>' : '') + '<button class="btn btn-line btn-sm" type="button" id="salir">Salir</button></div>' +
        '<div class="rf-tabs"><button type="button" data-t="generar">Generar</button><button type="button" data-t="tickets">Base de datos</button><button type="button" data-t="importar">Importar</button>' + (coord ? '<button type="button" data-t="resumen">Resumen</button>' : '') + '</div><div id="eCuerpo"></div>';
      $('#salir').onclick = function () { D.salir().then(function () { E.yo = null; E.tickets = []; E.equipo = []; E.guardados = []; E.ajustes = null; E.tab = 'generar'; login(); }); };
      $$('[data-t]', caja).forEach(function (b) { b.onclick = function () { E.tab = b.dataset.t; pintarTab(); window.scrollTo(0, 0); }; });
      pintarTab();
    });
  }
  function pintarTab() {
    $$('[data-t]', caja).forEach(function (b) { b.classList.toggle('on', b.dataset.t === E.tab); if (b.dataset.t === E.tab) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    ({ generar: vGenerar, tickets: vTickets, importar: vImportar, resumen: vResumen, config: vConfig })[E.tab]($('#eCuerpo'));
  }

  /* ---------- Generar ---------- */
  function porNombre(a, b) { return a.localeCompare(b, 'es'); }
  function opciones(l, elegido, vacio) { // agrega el valor actual si ya no está en la lista
    if (elegido && l.indexOf(elegido) < 0) l = l.concat(elegido);
    return (vacio ? '<option value="">' + vacio + '</option>' : '') + l.map(function (n) { return '<option value="' + esc(n) + '"' + (n === elegido ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
  }
  // Promotores de la rifa, en orden alfabético
  function promotores(elegido, vacio) {
    var l = correlativos().map(function (p) { return p.nombre; });
    if (elegido && l.indexOf(elegido) < 0) l.push(elegido);
    return opciones(l.sort(porNombre), elegido, vacio);
  }
  // La hoja dice "Sheyla": si solo un promotor (o una persona del panel) se llama así, se guarda su nombre completo
  function norma(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  function promotorDeHoja(x) {
    var b = norma(x);
    function buscar(l) { return l.filter(function (m) { var n = norma(m.nombre); return b && (n === b || n.indexOf(b + ' ') === 0); }); }
    var l = buscar(correlativos());
    if (!l.length) l = buscar(E.equipo);
    return l.length === 1 ? l[0].nombre : x;
  }
  // Área y primer número con los que empezó la rifa, por primer nombre. Solo se usa
  // mientras falte 07_rifa_configuracion.sql: después manda la tabla rifa_promotores.
  var INICIAL = {
    junior:   ['General & Finanzas', 10001], sheyla:   ['General', 20001],      lucerito: ['Marketing', 30001],
    breinner: ['Operaciones', 40001],        maria:    ['Operaciones', 50001],  blanca:   ['GdA', 60001],
    carla:    ['GdA', 70001],                delvick:  ['Growth', 80001],       maritza:  ['Growth', 90001],
    nhayelli: ['GHumana', 100001],           ana:      ['GHumana', 110001],     angelina: ['General', 120001],
    jeharet:  ['Operaciones', 130001],       alicia:   ['GdA', 140001],         mishelle: ['GdA', 150001]
  };
  function clave(promotor) { return norma(promotor).split(' ')[0]; }
  // Todas las personas del panel: [{ id, nombre, activo, promotor, area, desde }]
  function personas() {
    return E.equipo.map(function (m) {
      var g = (E.guardados || []).find(function (x) { return x.miembro_id === m.id; }), i = INICIAL[clave(m.nombre)] || ['', null];
      if (!E.ajustes) return { id: m.id, nombre: m.nombre, activo: m.activo, promotor: m.activo, area: g ? g.area : i[0], desde: g ? g.desde : i[1] };
      return { id: m.id, nombre: m.nombre, activo: m.activo, promotor: !!g && g.promotor, area: g ? g.area : '', desde: g ? g.desde : null };
    });
  }
  // Solo los promotores, con el fin de su correlativo: donde empieza el siguiente, o a los 10 000 números
  function correlativos() {
    var l = personas().filter(function (p) { return p.promotor; });
    l.forEach(function (p) {
      p.hasta = p.desde && l.reduce(function (h, x) { return x.desde > p.desde ? Math.min(h, x.desde - 1) : h; }, p.desde + 9999);
    });
    return l;
  }
  function delPromotor(nombre) { return correlativos().find(function (p) { return norma(p.nombre) === norma(nombre); }) || { area: '', desde: null }; }
  // Ventas a su nombre. "Sheyla", como en la hoja, cuenta para Sheyla Campos.
  function ventasDe(promotor) { return E.tickets.filter(function (t) { return norma(promotorDeHoja(t.promotor)) === norma(promotor); }); }
  // Igual que rifa_normalizar en Supabase: "General & Finanzas" y "general finanzas" son la misma área
  function claveArea(a) { return norma(a).replace(/[^a-z0-9]+/g, ' ').trim(); }
  // Las guardadas más las que ya usan los promotores o los tickets
  function areas() {
    var vistas = {};
    return ((E.ajustes && E.ajustes.areas) || []).concat(correlativos().map(function (p) { return p.area; }), E.tickets.map(function (t) { return t.area; }))
      .filter(function (a) { var k = claveArea(a); return k && !vistas[k] && (vistas[k] = 1); }).sort(porNombre);
  }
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
  function pagos() { return E.ajustes && E.ajustes.pagos.length ? E.ajustes.pagos : ['YAPE', 'PLIN', 'EFECTIVO', 'BANCO']; }
  function vGenerar(c) {
    var yoVendo = correlativos().find(function (p) { return p.id === E.yo.id; }); // sale marcado si es promotor
    c.innerHTML = '<div class="rf-gen"><form class="card" novalidate>' +
      '<div class="campo"><label class="rf-label" for="g-nom">Nombres</label><input class="form-input" id="g-nom" maxlength="80" autocomplete="off"></div>' +
      '<div class="campo"><label class="rf-label" for="g-ape">Apellidos</label><input class="form-input" id="g-ape" maxlength="80" autocomplete="off"></div>' +
      '<div class="grid2"><div class="campo"><label class="rf-label" for="g-wsp">Nro. de celular</label><input class="form-input" id="g-wsp" type="tel" inputmode="tel" maxlength="18" autocomplete="off" placeholder="987 654 321"></div>' +
      '<div class="campo"><label class="rf-label" for="g-red">Instagram o Facebook</label><input class="form-input" id="g-red" maxlength="80" autocomplete="off" placeholder="Opcional"></div></div>' +
      '<div class="campo"><label class="rf-label" for="g-can">Cantidad de tickets</label><div class="rf-cant"><button type="button" data-d="-1" aria-label="Quitar uno">−</button><input class="form-input" id="g-can" inputmode="numeric" value="1" maxlength="3"><button type="button" data-d="1" aria-label="Agregar uno">+</button></div></div>' +
      '<div class="campo"><label class="rf-label" for="g-pago">Transferencia</label><select class="form-select" id="g-pago">' + opciones(pagos()) + '<option value="">Aún no paga</option></select></div>' +
      '<div class="campo"><label class="rf-label" for="g-prom">Vendido por (promotor)</label><select class="form-select" id="g-prom">' + promotores(yoVendo ? yoVendo.nombre : '', yoVendo ? '' : 'Elige un promotor') + '</select></div>' +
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
      e.classList.toggle('mal', !a && !!$('#g-prom').value || l.length > 0);
      e.textContent = !a && !$('#g-prom').value ? 'Se propone solo cuando eliges al promotor.' : !a ? (delPromotor($('#g-prom').value).desde ? '' : quien + ' no tiene un correlativo. ') + 'Escribe el número del ticket.' : l.length ? yaOcupados(l) + ' Elige otro.' :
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
  function registro(t) { var m = E.equipo.find(function (x) { return x.id === t.creado_por; }); return m ? m.nombre : t.miembros ? t.miembros.nombre : t.creado_por && t.creado_por === E.yo.id ? E.yo.nombre : ''; }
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
      '<button class="btn btn-line" type="button" id="t-csv"><i class="ti ti-table-export" aria-hidden="true"></i> Exportar</button>' + (coordina() ? '<button class="btn btn-line rf-borrar" type="button" id="t-del"><i class="ti ti-trash" aria-hidden="true"></i> Eliminar</button>' : '') + '</div><div class="rf-sel" hidden></div><div class="rf-tabla-w"></div>';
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
    var coord = coordina();
    var d = dialogo('<form novalidate><h2>Corregir ticket N° ' + T.numero(t.numero) + '</h2>' +
      (coord ? '<div class="campo"><label class="rf-label" for="m-numero">Número del ticket</label><input class="form-input" id="m-numero" inputmode="numeric" maxlength="6" autocomplete="off" value="' + t.numero + '"><div class="ayuda">Si lo cambias, el QR sigue siendo el mismo. Vuelve a enviar la imagen, porque la anterior tiene el número viejo.</div></div>' : '') + '<div class="rf-campos">' + [['nombres', 'Nombres'], ['apellidos', 'Apellidos'], ['whatsapp', 'Nro. de celular'], ['red_social', 'Instagram o Facebook'], ['promotor', 'Vendido por (promotor)'], ['area', 'Área'], ['fecha_venta', 'Fecha de venta'], ['metodo_pago', 'Transferencia']].map(function (x) {
      if (x[0] === 'area') return '<div class="campo"><label class="rf-label" for="m-area">Área</label><select class="form-select" id="m-area">' + opciones(areas(), t.area, 'Sin área') + '</select></div>';
      if (x[0] === 'metodo_pago') return '<div class="campo"><label class="rf-label" for="m-metodo_pago">Transferencia</label><select class="form-select" id="m-metodo_pago">' + opciones(pagos(), t.metodo_pago, 'Sin dato') + '</select></div>';
      if (x[0] === 'promotor') return '<div class="campo"><label class="rf-label" for="m-promotor">' + x[1] + '</label><select class="form-select" id="m-promotor">' + promotores(t.promotor, t.promotor ? '' : 'Sin dato') + '</select></div>';
      return '<div class="campo"><label class="rf-label" for="m-' + x[0] + '">' + x[1] + '</label><input class="form-input" id="m-' + x[0] + '" maxlength="80"' + (x[0] === 'fecha_venta' ? ' type="date"' : '') + ' value="' + esc(t[x[0]]) + '"></div>';
    }).join('') + '</div><p class="rf-error" role="alert" hidden></p><div class="btns"><button class="btn btn-primary" type="submit">Guardar</button><button class="btn btn-line" type="button" data-cerrar>Cancelar</button></div></form>');
    $('#m-promotor').onchange = function () {
      var a = claveArea(areaDe(this.value)), o = $$('#m-area option').find(function (x) { return a && claveArea(x.value) === a; });
      if (o) o.selected = true;
    };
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

  /* ---------- Resumen: cuánto se recaudó por área y por promotor ---------- */
  function vResumen(c) {
    function pintar() {
      var l = E.tickets.filter(function (t) { return t.estado !== 'anulado'; }), nombres = {};
      areas().forEach(function (a) { nombres[claveArea(a)] = a; });
      function suma(l) {
        var pag = l.filter(function (t) { return t.estado === 'pagado'; }).length;
        return { n: l.length, pag: pag * C.rifa.precio, pen: (l.length - pag) * C.rifa.precio };
      }
      // base: nombres que salen aunque no tengan ventas
      function tabla(titulo, columna, base, deTicket, vacio) {
        var g = {};
        base.forEach(function (n) { if (n) g[n] = []; });
        l.forEach(function (t) { var n = deTicket(t) || vacio; (g[n] = g[n] || []).push(t); });
        var filas = Object.keys(g).map(function (n) { return Object.assign({ nombre: n }, suma(g[n])); })
          .sort(function (a, b) { return b.pag - a.pag || b.pen - a.pen || porNombre(a.nombre, b.nombre); });
        var max = Math.max.apply(null, [1].concat(filas.map(function (f) { return f.pag; }))), t = suma(l);
        return '<section><h2>' + titulo + '</h2><table class="rf-suma"><thead><tr><th scope="col">' + columna + '</th><th scope="col">Tickets</th><th scope="col">Recaudado</th><th scope="col">Por cobrar</th></tr></thead><tbody>' +
          filas.map(function (f) { return '<tr><th scope="row">' + esc(f.nombre) + '<span class="barra" aria-hidden="true"><i style="width:' + (f.pag / max * 100).toFixed(1) + '%"></i></span></th><td>' + f.n + '</td><td class="pag">' + R.soles(f.pag) + '</td><td>' + (f.pen ? R.soles(f.pen) : '0') + '</td></tr>'; }).join('') +
          '</tbody><tfoot><tr><th scope="row">Total</th><td>' + t.n + '</td><td class="pag">' + R.soles(t.pag) + '</td><td>' + (t.pen ? R.soles(t.pen) : '0') + '</td></tr></tfoot></table></section>';
      }
      var t = suma(l);
      c.innerHTML = '<div class="rf-kpis"><div><strong>' + R.soles(t.pag) + '</strong>recaudado</div><div><strong>' + R.soles(t.pen) + '</strong>por cobrar</div><div><strong>' + t.n + '</strong>tickets vendidos</div></div>' +
        '<div class="rf-resumen">' + tabla('Por área', 'Área', areas(), function (t) { return nombres[claveArea(t.area)]; }, 'Sin área') +
        tabla('Por promotor', 'Promotor', correlativos().map(function (p) { return p.nombre; }), function (t) { return promotorDeHoja(t.promotor); }, 'Sin promotor') + '</div>' +
        '<p class="rf-nota">Recaudado cuenta los tickets pagados y por cobrar los pendientes, con el aporte de ' + R.soles(C.rifa.precio) + ' por ticket. Los anulados no cuentan. El área es la que quedó guardada en cada ticket.</p>';
    }
    pintar();
    traer().then(function () { if (E.tab === 'resumen' && document.contains(c)) pintar(); }).catch(function (e) { R.toast(e.message, 'error'); });
  }

  /* ---------- Configuración (ícono junto a Salir, solo coordinación) ---------- */
  function vConfig(c) {
    var SECS = [['evento', 'Evento', cEvento], ['promotores', 'Promotores', cPromotores], ['areas', 'Áreas', cAreas], ['ventas', 'Pagos y mensaje', cVentas]];
    c.innerHTML = '<div class="rf-config"><h2>Configuración</h2>' + (E.ajustes ? '' : '<div class="alert alert-r">Para usar toda la configuración falta ejecutar 07_rifa_configuracion.sql en Supabase. Mientras tanto solo puedes guardar la fecha, la hora, el aporte y los ganadores.</div>') +
      '<div class="rf-secs">' + SECS.map(function (s) { return '<button type="button" data-c="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      SECS.map(function (s) { return '<section id="c-' + s[0] + '" hidden></section>'; }).join('') + '</div>';
    // Las cuatro quedan dibujadas: pasar de una a otra no pierde lo que se estaba escribiendo
    function ver(k) {
      E.seccion = k;
      SECS.forEach(function (s) { $('#c-' + s[0]).hidden = s[0] !== k; });
      $$('[data-c]', c).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.c === k); });
    }
    $$('[data-c]', c).forEach(function (b) { b.onclick = function () { ver(b.dataset.c); }; });
    SECS.forEach(function (s) { s[2]($('#c-' + s[0])); });
    ver(E.seccion || 'evento');
  }
  var PIE = '<p class="rf-error" role="alert" hidden></p>';
  function guardarBtn(libre) { return '<button class="btn btn-primary btn-lg" type="submit"' + (libre || E.ajustes ? '' : ' disabled') + '>Guardar cambios</button>' + PIE; }
  // accion() devuelve una promesa; si falla, el mensaje sale bajo el botón
  function alGuardar(c, accion) {
    $('form', c).onsubmit = function (e) {
      e.preventDefault();
      var b = $('button[type=submit]', c), err = $('.rf-error', c);
      err.hidden = true;
      function mal(m) { err.hidden = false; err.textContent = m; }
      var p = accion(mal);
      if (!p) return;
      ocupado(b, true);
      p.catch(function (x) { mal(x.message); }).then(function () { ocupado(b, false); });
    };
  }

  function cEvento(c) {
    var r = C.rifa, off = E.ajustes ? '' : ' disabled';
    function campo(id, nombre, valor, max, extra) { return '<div class="campo"><label class="rf-label" for="' + id + '">' + nombre + '</label><input class="form-input" id="' + id + '" maxlength="' + max + '" value="' + esc(valor) + '"' + (extra || '') + '></div>'; }
    c.innerHTML = '<form class="rf-evento" novalidate><h3>Sorteo</h3><div class="grid2">' + campo('v-fecha', 'Fecha del sorteo', r.fecha, 10, ' type="date"') + campo('v-hora', 'Hora', r.hora, 20, ' placeholder="8:00 p. m."') + '</div>' +
      campo('v-precio', 'Aporte por ticket (S/)', r.precio, 8, ' inputmode="decimal"') +
      '<h3>Textos del ticket y de la página</h3>' + campo('v-nombre', 'Nombre de la rifa', r.nombre, 60, off) + campo('v-lema', 'Lema', r.lema, 80, off) +
      '<div class="grid2">' + campo('v-canal', 'Red donde se transmite', r.canal, 30, off) + campo('v-cuenta', 'Cuenta', r.cuenta, 60, off) + '</div>' + campo('v-url', 'Enlace de la cuenta', r.canal_url, 300, ' type="url"' + off) +
      '<h3>Premios</h3><p>Aquí cambias los textos. Las fotos de los premios se cambian aparte.</p>' +
      r.premios.map(function (p) { return '<div class="grid2">' + campo('v-n' + p.puesto, T.premio(p), p.nombre, 60, off) + campo('v-d' + p.puesto, 'Detalle', p.detalle, 60, off) + '</div>'; }).join('') +
      '<h3>Tickets ganadores</h3><p>Complétalo después del sorteo. El número y el nombre corto aparecen en la web, y quien busque ese ticket verá que ganó.</p>' +
      r.premios.map(function (p) { return campo('v-g' + p.puesto, esc(T.premio(p) + ': ' + p.nombre), p.ganador ? T.numero(p.ganador) : '', 6, ' inputmode="numeric" placeholder="Número ganador"'); }).join('') + guardarBtn(true) + '</form>';
    alGuardar(c, function (mal) {
      var g = {}, premios = {}, falta = '', precio = Number($('#v-precio').value.replace(',', '.'));
      function v(id) { return $('#' + id).value.trim(); }
      if (!v('v-fecha') || !(precio > 0)) return mal('Revisa la fecha y el aporte.');
      r.premios.forEach(function (p) {
        g[p.puesto] = Number(v('v-g' + p.puesto).replace(/\D/g, '')) || null;
        premios[p.puesto] = { nombre: v('v-n' + p.puesto), detalle: v('v-d' + p.puesto) };
        if (!premios[p.puesto].nombre) falta = 'Escribe el nombre de cada premio.';
      });
      var nums = Object.keys(g).map(function (k) { return g[k]; }).filter(Boolean);
      if (nums.some(function (n, i) { return nums.indexOf(n) !== i; })) return mal('Un mismo ticket aparece en dos premios. Revisa los números.');
      if (!v('v-nombre') || !v('v-lema') || !v('v-canal') || !v('v-cuenta')) falta = 'Completa el nombre, el lema, la red y la cuenta.';
      if (!/^https:\/\/\S+$/.test(v('v-url'))) falta = falta || 'El enlace de la cuenta debe empezar con https://';
      if (falta) return mal(falta);
      var p = { fecha: v('v-fecha'), hora: v('v-hora'), precio: precio, ganadores: g };
      if (E.ajustes) Object.assign(p, { nombre: v('v-nombre'), lema: v('v-lema'), canal: v('v-canal'), cuenta: v('v-cuenta'), canal_url: v('v-url'), premios: premios });
      return D.rpc('rifa_guardar_evento', { p: p }).then(C.cargarEvento).then(function () { r = C.rifa; R.toast('Cambios guardados. Ya se ven en la web y en los tickets.'); });
    });
  }

  function cPromotores(c) {
    function pintar() {
      var l = personas().sort(function (a, b) { return b.promotor - a.promotor || (a.promotor ? (a.desde || 1e7) - (b.desde || 1e7) : 0) || porNombre(a.nombre, b.nombre); });
      c.innerHTML = '<form class="rf-proms" novalidate><h3>Promotores de esta rifa</h3><p>Marca a quienes venden. Salen todas las personas registradas en el panel, activas o no. Quien esté marcado puede entrar aquí con su correo y contraseña del panel, aunque esté inactivo, y ve la lista de compradores.</p>' +
        '<div class="rf-prom cab" aria-hidden="true"><span>Promotor</span><span>Primer número</span><span>Área</span><span>Siguiente</span></div>' +
        l.map(function (p) {
          return '<div class="rf-prom' + (p.promotor ? '' : ' no') + '" data-id="' + esc(p.id) + '"><label class="quien"><input type="checkbox" data-k="promotor"' + (p.promotor ? ' checked' : '') + '><strong>' + esc(p.nombre) + '</strong>' + (p.activo ? '' : '<em>Inactivo en el panel</em>') + '</label>' +
            '<label><span>Primer número</span><input class="form-input" data-k="desde" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="Primer número de ' + esc(p.nombre) + '" placeholder="Ninguno" value="' + (p.desde || '') + '"></label>' +
            '<label><span>Área</span><select class="form-select" data-k="area" aria-label="Área de ' + esc(p.nombre) + '">' + opciones(areas(), p.area, 'Sin área') + '</select></label>' +
            '<div class="sig"><span>Siguiente </span>' + (p.promotor && siguiente(p.nombre, 1) || 'Ninguno') + '</div></div>';
        }).join('') + '<p class="nota">El número que se propone al generar sigue al mayor del correlativo de cada promotor. Si desmarcas a alguien, sus tickets vendidos se quedan a su nombre. Para registrar a una persona nueva usa el <a href="panel.html">panel</a>, en Equipo.</p>' + guardarBtn() + '</form>';
      $$('[data-k=promotor]', c).forEach(function (x) {
        x.onchange = function () {
          var f = x.closest('.rf-prom'), i = $('[data-k=desde]', f);
          f.classList.toggle('no', !x.checked);
          if (!x.checked || i.value) return;
          var max = $$('.rf-prom[data-id]', c).reduce(function (h, y) { return Math.max(h, Number($('[data-k=desde]', y).value) || 0); }, 0);
          i.value = Math.min(999999, Math.floor((max + 9999) / 10000) * 10000 + 1); // la siguiente decena de mil libre
        };
      });
      alGuardar(c, guardar);
    }
    function guardar(mal) {
      var vistos = {}, m = '', antes = personas(), pasan = [];
      var p = $$('.rf-prom[data-id]', c).map(function (f) {
        var i = $('[data-k=desde]', f), x = i.value.trim(), n = /^\d+$/.test(x) ? Number(x) : 0, quien = $('strong', f).textContent, si = $('[data-k=promotor]', f).checked;
        i.removeAttribute('aria-invalid');
        var e = !si ? '' : x && !n ? 'El primer número de ' + quien + ' no es válido.' : n && vistos[n] ? vistos[n] + ' y ' + quien + ' tienen el mismo primer número.' : '';
        if (e) i.setAttribute('aria-invalid', 'true');
        m = m || e; if (si && n) vistos[n] = quien;
        var fila = { miembro_id: f.dataset.id, promotor: si, area: $('[data-k=area]', f).value, desde: n || null };
        var a = antes.find(function (y) { return y.id === fila.miembro_id; });
        var otros = si && fila.area && claveArea(a.area) !== claveArea(fila.area) ? ventasDe(quien).filter(function (t) { return claveArea(t.area) !== claveArea(fila.area); }) : [];
        if (otros.length) pasan.push({ fila: fila, quien: quien, tickets: otros.map(function (t) { return t.numero; }) });
        return fila;
      });
      if (m) return mal(m);
      return (pasan.length ? preguntar(pasan) : Promise.resolve(true)).then(function (sigue) {
        return sigue && D.rpc('rifa_guardar_promotores', { p: p }).then(function () {
          E.guardados = p;
          return Promise.all([traer(), D.promotores().then(function (l) { E.guardados = l; })]).catch(function () { /* ya se guardó */ });
        }).then(function () { if (document.contains(c)) { pintar(); cAreas($('#c-areas')); } R.toast('Promotores guardados.'); });
      });
    }
    // Un cambio de área vale para los tickets nuevos. Los ya vendidos solo pasan si se acepta.
    function preguntar(pasan) {
      return new Promise(function (ok) {
        var si = false, d = dialogo('<h2>¿Pasar también los tickets vendidos?</h2><p class="rf-ayuda">Los tickets nuevos ya saldrán con el área nueva. Estos ya están vendidos con otra área:</p><ul class="rf-lista">' +
          pasan.map(function (x) { return '<li><strong>' + esc(x.quien) + '</strong> ' + cuantos(x.tickets.length) + ' a ' + esc(x.fila.area) + '</li>'; }).join('') + '</ul>' +
          '<div class="btns rf-tres"><button class="btn btn-primary" type="button" data-r="todos">Sí, pasarlos</button><button class="btn btn-line" type="button" data-r="nuevos">No, solo los nuevos</button><button class="btn btn-line" type="button" data-cerrar>Cancelar</button></div>');
        $$('[data-r]', d).forEach(function (b) {
          b.onclick = function () { si = true; if (b.dataset.r === 'todos') pasan.forEach(function (x) { x.fila.tickets = x.tickets; }); d.close(); };
        });
        d.addEventListener('close', function () { ok(si); });
      });
    }
    pintar();
  }

  function cAreas(c) {
    function uso(a) {
      var k = claveArea(a), p = correlativos().filter(function (x) { return claveArea(x.area) === k; }).length, t = E.tickets.filter(function (x) { return claveArea(x.area) === k; }).length;
      return { n: p + t, texto: [p && p + (p === 1 ? ' promotor' : ' promotores'), t && cuantos(t)].filter(Boolean).join(' y ') || 'Sin uso' };
    }
    function fila(a) {
      var u = a ? uso(a) : { n: 0, texto: 'Nueva' };
      return '<div class="rf-area" data-antes="' + esc(a) + '"><input class="form-input" maxlength="80" autocomplete="off" aria-label="' + (a ? 'Nombre del área ' + esc(a) : 'Nombre del área nueva') + '" value="' + esc(a) + '"><span>' + u.texto + '</span>' +
        '<button type="button" class="quitar" aria-label="Quitar ' + esc(a || 'el área nueva') + '"' + (u.n ? ' disabled title="Tiene promotores o tickets"' : ' title="Quitar"') + '>' + icono('trash') + '</button></div>';
    }
    c.innerHTML = '<form class="rf-proms rf-areas" novalidate><h3>Áreas</h3><p>Al cambiar un nombre se corrige también en sus promotores y en sus tickets vendidos. Para juntar dos áreas, escribe el mismo nombre en las dos. Solo se puede quitar un área sin uso.</p><div class="lista">' + areas().map(fila).join('') + '</div>' +
      '<button class="btn btn-line" type="button" id="a-mas">' + icono('plus') + 'Agregar área</button>' + guardarBtn() + '</form>';
    $('#a-mas').onclick = function () { $('.lista', c).insertAdjacentHTML('beforeend', fila('')); $('.rf-area:last-child input', c).focus(); };
    $('.lista', c).onclick = function (e) { var b = e.target.closest('.quitar'); if (b) b.closest('.rf-area').remove(); };
    alGuardar(c, function (mal) {
      var p = $$('.rf-area', c).map(function (f) { return { antes: f.dataset.antes, nombre: $('input', f).value.trim() }; }).filter(function (x) { return x.antes || x.nombre; });
      if (p.some(function (x) { return !claveArea(x.nombre); })) return mal('Escribe el nombre de cada área.');
      var vistas = {}, juntas = p.filter(function (x) {
        var k = claveArea(x.nombre), ya = vistas[k];
        if (ya) x.nombre = ya; else vistas[k] = x.nombre; // al juntar queda como se escribió primero
        return ya;
      });
      if (juntas.some(function (x) { return !x.antes; })) return mal('Esa área ya está en la lista: ' + juntas[0].nombre + '.');
      return (juntas.length ? confirmar(juntas) : Promise.resolve(true)).then(function (si) {
        return si && D.rpc('rifa_guardar_areas', { p: p }).then(function () {
          return Promise.all([traer(), D.promotores().then(function (l) { E.guardados = l; }), D.ajustes().then(function (a) { E.ajustes = a; })]);
        }).then(function () { if (document.contains(c)) { cAreas(c); cPromotores($('#c-promotores')); } R.toast('Áreas guardadas.'); });
      });
    });
    function confirmar(l) {
      return new Promise(function (ok) {
        var si = false, d = dialogo('<h2>¿Juntar estas áreas?</h2><p class="rf-ayuda">Sus promotores y sus tickets quedarán en una sola área y después no se podrán separar: <strong>' + esc(l.map(function (x) { return x.nombre; }).join(', ')) + '</strong>.</p>' +
          '<div class="btns"><button class="btn btn-line" type="button" data-cerrar>Cancelar</button><button class="btn btn-primary" type="button" id="a-si">Sí, juntar</button></div>');
        $('#a-si').onclick = function () { si = true; d.close(); };
        d.addEventListener('close', function () { ok(si); });
      });
    }
  }

  function cVentas(c) {
    var off = E.ajustes ? '' : ' disabled', actual = (E.ajustes && E.ajustes.mensaje) || MENSAJE;
    c.innerHTML = '<form class="rf-evento" novalidate><h3>Formas de pago</h3><p>Una por línea. Salen al generar un ticket, en Transferencia. "Aún no paga" siempre está.</p>' +
      '<label class="rf-label" for="c-pagos">Formas de pago</label><textarea class="form-textarea" id="c-pagos" rows="5"' + off + '>' + esc(pagos().join('\n')) + '</textarea>' +
      '<h3>Mensaje de WhatsApp</h3><p>Las palabras entre llaves se llenan solas: {nombre}, {tickets}, {enlace}, {sorteo} y {canal}. No uses emojis, porque algunos WhatsApp los muestran como un signo de interrogación.</p>' +
      '<label class="rf-label" for="c-msj">Mensaje</label><textarea class="form-textarea" id="c-msj" rows="8" maxlength="1000"' + off + '>' + esc(actual) + '</textarea>' +
      '<button class="btn btn-line btn-sm rf-volver" type="button" id="c-orig"' + off + '>Volver al mensaje original</button><div class="rf-previa"><strong>Así llega</strong><p id="c-previa"></p></div>' + guardarBtn() + '</form>';
    function previa() { $('#c-previa').textContent = mensaje([{ nombres: 'María', numero: 20001, compra: 'EJEMPLO' }, { numero: 20002 }], $('#c-msj').value.trim() || MENSAJE); }
    $('#c-msj').oninput = previa;
    $('#c-orig').onclick = function () { $('#c-msj').value = MENSAJE; previa(); };
    previa();
    alGuardar(c, function (mal) {
      var l = $('#c-pagos').value.split('\n').map(function (x) { return x.trim(); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }), m = $('#c-msj').value.trim();
      if (!l.length) return mal('Escribe al menos una forma de pago.');
      if (l.some(function (x) { return x.length > 40; })) return mal('Cada forma de pago puede tener hasta 40 letras.');
      if (m && m.indexOf('{enlace}') < 0) return mal('El mensaje debe incluir {enlace}, para que la persona vea su ticket.');
      if (/[\u2190-\u21ff\u2600-\u27bf\u2b00-\u2bff\ud83c-\ud83e]/.test(m)) return mal('Quita los emojis del mensaje.');
      var p = { pagos: l, mensaje: m === MENSAJE ? '' : m };
      return D.rpc('rifa_guardar_ajustes', { p: p }).then(function () { Object.assign(E.ajustes, p); R.toast('Cambios guardados.'); });
    });
  }

  /* =================================================================
     Arranque
     ================================================================= */
  $('#bannerDemo').hidden = !R.demo;
  if (!R.demo && !db) { caja.innerHTML = '<div class="alert alert-r">No pudimos conectar con la base de datos. Revisa tu internet y vuelve a cargar la página.</div>'; return; }
  C.cargarEvento().catch(function (e) { console.warn('Rifa:', e.message); }).then(function () { return D.sesion(); })
    .then(function (yo) { return yo ? abrirEquipo(yo) : login(); }).catch(function (e) { login(e.message); });
})();
