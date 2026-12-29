/* =====================================================================
   RUMBO · Rifa, página de compradores (rifa.html)
   Busca tickets por número, por nombre o con el QR. Aquí no se crean
   tickets: eso está en rifa-equipo.html y pide iniciar sesión.
   ===================================================================== */
(function () {
  'use strict';
  var R = window.RUMBO, T = window.RifaTicket, esc = R.esc;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var C = window.RIFA, D = C.D;
  var RESPALDO = C.RESPALDO, ESTADO = C.ESTADO, q = C.q, bajar = C.bajar, poner = C.poner, descargar = C.descargar, puedeCompartir = C.puedeCompartir, compartir = C.compartir, ocupado = C.ocupado, cuantos = C.cuantos;

  /* =================================================================
     VISTA PÚBLICA
     ================================================================= */
  function pintarEvento() {
    var v = {
      nombre: C.rifa.nombre, lema: C.rifa.lema, canal: C.rifa.canal, cuenta: C.rifa.cuenta,
      fecha: T.fechaLarga(C.rifa.fecha) + (C.rifa.hora ? ', ' + C.rifa.hora : ''), precio: R.soles(C.rifa.precio)
    };
    $$('[data-ev]').forEach(function (e) { e.textContent = v[e.dataset.ev]; });
    $('a[data-ev="cuenta"]').href = /^https:\/\//.test(C.rifa.canal_url) ? C.rifa.canal_url : RESPALDO.canal_url;
    $('#listaPremios').innerHTML = C.rifa.premios.map(function (p) {
      return '<article class="rf-premio"><img src="' + esc(p.imagen) + '" alt="" width="190" height="190">' +
        '<div><div class="p">' + esc(T.premio(p)) + '</div><h3>' + esc(p.nombre) + '</h3><div class="d">' + esc(p.detalle) + '</div></div>' +
        (p.ganador ? '<div class="g">Ticket ganador<strong>N° ' + T.numero(p.ganador) + '</strong>' + esc(T.nombre(p.ganador_nombre)) + '</div>' : '') + '</article>';
    }).join('');
    Object.assign($('#comprarWsp'), C.enlaceWsp(R.cfg.whatsapp, 'Hola RUMBO, quiero adquirir mi rifa solidaria de ' + v.precio + ' para el sorteo del ' + v.fecha.toLowerCase() + '.'));
  }

  function error(m) { var e = $('#errorBusqueda'); e.hidden = !m; e.textContent = m || ''; }

  function buscar(rpc, p, vacio, boton) {
    error('');
    ocupado(boton, true);
    return D.rpc(rpc, p).then(function (l) {
      if (!l || !l.length) { $('#resultado').hidden = true; error(vacio); return; }
      l.forEach(function (t) { t.nombre = T.nombre(t.nombre); });
      mostrar(l);
    }).catch(function (e) { error(e.message); }).then(function () { ocupado(boton, false); });
  }

  var vigia = null;
  function mostrar(lista) {
    var c = $('#resultado'), uno = lista.length === 1;
    var ancho = uno && window.matchMedia('(min-width: 760px)').matches, formato = ancho ? 'boleto' : 'historia';
    var nombres = lista.map(function (t) { return t.nombre; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
    var pend = lista.some(function (t) { return t.estado === 'pendiente'; });
    if (vigia) vigia.disconnect();
    $$('.img', c).forEach(function (e) { if (e.dataset.url) URL.revokeObjectURL(e.dataset.url); });
    c.innerHTML = '<div class="rf-res-in"><h2>' + (uno ? 'Ticket N° ' + T.numero(lista[0].numero) : 'Encontramos ' + cuantos(lista.length)) + (nombres.length === 1 ? ' de ' + esc(nombres[0]) : '') + '</h2>' +
      (nombres.length > 1 ? '<p>Hay más de una persona con ese nombre. Escribe tus nombres y apellidos completos para ver solo los tuyos.</p>' : '') +
      (pend ? '<p>Los tickets con pago pendiente se confirman cuando recibimos tu aporte. Si ya pagaste, <a ' + C.wsp(R.cfg.whatsapp, 'Hola RUMBO, ya pagué mi ticket de la rifa y aparece como pendiente.') + '>escríbenos</a>.</p>' : '') +
      '<div class="rf-tickets' + (uno ? ' uno' : '') + '">' + lista.map(function (t, i) {
        var g = C.rifa.premios.find(function (p) { return p.ganador === t.numero; });
        return '<article class="rf-ticket" data-i="' + i + '">' + (g ? '<div class="rf-gana">¡Felicidades! Este ticket ganó el ' + esc(T.premio(g)) + '</div>' : '') +
          '<div class="img ' + formato + '"></div><div class="linea"><strong>N° ' + T.numero(t.numero) + '</strong><span class="rf-chip ' + t.estado + '">' + ESTADO[t.estado] + '</span>' +
          '<button class="btn btn-line btn-sm" type="button" data-copiar><i class="ti ti-copy" aria-hidden="true"></i> Copiar</button>' +
          '<button class="btn btn-primary btn-sm" type="button" data-bajar><i class="ti ti-download" aria-hidden="true"></i> Descargar</button>' +
          (puedeCompartir() ? '<button class="btn btn-line btn-sm" type="button" data-compartir disabled><i class="ti ti-share" aria-hidden="true"></i> Compartir</button>' : '') + '</div></article>';
      }).join('') + '</div></div>';
    c.hidden = false;
    // Con muchos tickets, cada imagen se dibuja recién cuando se acerca a la pantalla
    vigia = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        vigia.unobserve(e.target);
        var t = lista[e.target.dataset.i];
        poner($('.img', e.target), t, formato).then(function (i) {
          var b = $('[data-compartir]', e.target);
          if (b) { b.disabled = false; b.onclick = function () { compartir(t, i.blob); }; }
        }).catch(function (x) { R.toast(x.message, 'error'); });
      });
    }, { rootMargin: '400px' });
    $$('.rf-ticket', c).forEach(function (a) {
      vigia.observe(a);
      $('[data-copiar]', a).onclick = function () { C.copiar(lista[a.dataset.i], formato, this); };
      $('[data-bajar]', a).onclick = function () { descargar(lista[a.dataset.i], ancho ? 'boleto' : 'historia'); };
    });
    c.focus({ preventScroll: true });
    c.scrollIntoView();
  }

  function modo(m) {
    $$('.rf-modos button').forEach(function (b) {
      var si = b.dataset.modo === m;
      b.setAttribute('aria-selected', si); b.tabIndex = si ? 0 : -1;
      $('#modo-' + b.dataset.modo).hidden = !si;
    });
    error('');
    if (m !== 'qr') cerrarCamara();
  }

  function porNumero(n) { return buscar('rifa_buscar_numero', { p_numero: n }, 'No existe un ticket con el número ' + T.numero(n) + '. Revisa los dígitos e intenta otra vez.', $('#modo-numero button')); }
  function porCodigo(c) { return buscar('rifa_ver_codigo', { p_codigo: c }, 'Este QR no corresponde a un ticket de la rifa actual.'); }

  // Del QR solo se usan el código o el número. Nunca se abre la dirección que trae.
  function leerQR(texto) {
    var t = /[?&]t=([CT][A-Z0-9]{11})\b/i.exec(texto), n = /[?&]n=(\d{1,6})\b/.exec(texto);
    if (t) return porCodigo(t[1].toUpperCase());
    if (n) return porNumero(Number(n[1]));
    error('Ese QR no es de un ticket de RUMBO.');
  }

  var lector = null;
  function cargarLector() {
    if (!lector) lector = new Promise(function (ok, mal) {
      if (window.jsQR) return ok();
      var s = document.createElement('script');
      s.src = 'js/vendor/jsQR.js?v=1'; s.onload = ok;
      s.onerror = function () { lector = null; mal(new Error('No se pudo cargar el lector de QR. Revisa tu internet.')); };
      document.head.appendChild(s);
    });
    return lector;
  }
  var camara = null, pedido = 0;
  function cerrarCamara() {
    pedido++;
    if (camara) camara.getTracks().forEach(function (t) { t.stop(); });
    camara = null;
    $('#camara').hidden = true;
    $('#btnCamara').innerHTML = '<i class="ti ti-camera" aria-hidden="true"></i> Abrir la cámara';
  }
  function abrirCamara() {
    if (camara) return cerrarCamara();
    error('');
    if (!navigator.mediaDevices) return error('Este navegador no permite usar la cámara. Sube la imagen del ticket.');
    var mio = ++pedido;
    Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }), cargarLector()]).then(function (r) {
      if (mio !== pedido) { r[0].getTracks().forEach(function (t) { t.stop(); }); return; } // cambió de pestaña mientras tanto
      camara = r[0];
      var v = $('#video'), cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true });
      v.srcObject = camara; v.play();
      $('#camara').hidden = false;
      $('#btnCamara').textContent = 'Cerrar la cámara';
      (function mirar() {
        if (!camara || mio !== pedido) return;
        if (v.videoWidth) {
          var k = Math.min(1, 640 / v.videoWidth);
          cv.width = v.videoWidth * k; cv.height = v.videoHeight * k;
          x.drawImage(v, 0, 0, cv.width, cv.height);
          var d = x.getImageData(0, 0, cv.width, cv.height), q = window.jsQR(d.data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
          if (q && q.data) { cerrarCamara(); leerQR(q.data); return; }
        }
        setTimeout(mirar, 120);
      })();
    }).catch(function (e) {
      error(e.name === 'NotAllowedError' ? 'No diste permiso para usar la cámara. También puedes subir la imagen del ticket.' : e.name === 'NotFoundError' ? 'No encontramos una cámara. Sube la imagen del ticket.' : e.message);
    });
  }
  function leerImagen(f) {
    if (!f) return;
    error('');
    var url = URL.createObjectURL(f), img = new Image();
    img.onerror = function () { URL.revokeObjectURL(url); error('No pudimos abrir esa imagen. Prueba con una captura de pantalla.'); };
    img.onload = function () {
      cargarLector().then(function () {
        var q = null;
        [1200, 2000, 700].some(function (max) { // prueba varios tamaños: ayuda con fotos y capturas
          var k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas'), x = cv.getContext('2d');
          cv.width = img.width * k; cv.height = img.height * k; x.drawImage(img, 0, 0, cv.width, cv.height);
          q = window.jsQR(x.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          return q && q.data;
        });
        if (q && q.data) leerQR(q.data); else error('No encontramos un QR en esa imagen. Procura que se vea completo y nítido.');
      }).catch(function (e) { error(e.message); }).then(function () { URL.revokeObjectURL(url); });
    };
    img.src = url;
  }

  function iniciarPublico() {
    $$('.rf-modos button').forEach(function (b, i, todos) {
      b.onclick = function () { modo(b.dataset.modo); };
      b.onkeydown = function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { var s = todos[(i + d + todos.length) % todos.length]; modo(s.dataset.modo); s.focus(); }
      };
    });
    $('#modo-numero').onsubmit = function (e) {
      e.preventDefault();
      var n = Number($('#b-numero').value.replace(/\D/g, ''));
      if (!n || n > 999999) return error('Escribe el número de tu ticket, por ejemplo 200001.');
      porNumero(n);
    };
    $('#modo-nombre').onsubmit = function (e) {
      e.preventDefault();
      var n = $('#b-nombres').value.trim(), a = $('#b-apellidos').value.trim();
      if (n.length < 2 || a.length < 2) return error('Escribe al menos un nombre y un apellido.');
      buscar('rifa_buscar_nombre', { p_nombres: n, p_apellidos: a }, 'No encontramos tickets con ese nombre. Escríbelo como lo diste al comprar, o prueba solo con tu primer nombre y tu primer apellido.', $('button', this));
    };
    $('#btnCamara').onclick = abrirCamara;
    $('#qrArchivo').onchange = function () { leerImagen(this.files[0]); this.value = ''; };
    window.addEventListener('pagehide', cerrarCamara);
  }

  /* =================================================================
     Arranque
     ================================================================= */
  $('#bannerDemo').hidden = !R.demo;
  pintarEvento();
  iniciarPublico();
  // Primero el evento, para que el ticket salga con la fecha correcta
  C.cargarEvento().then(pintarEvento).catch(function (e) { console.warn('Rifa:', e.message); }).then(function () {
    var t = R.params.get('t'), n = Number(R.params.get('n'));
    if (/^[CT][A-Z0-9]{11}$/i.test(t || '')) { modo('qr'); porCodigo(t.toUpperCase()); }
    else if (n > 0 && n <= 999999) { $('#b-numero').value = T.numero(n); porNumero(n); }
  });
})();
