/* =====================================================================
   RUMBO · Dibujo del ticket virtual de la rifa
   RifaTicket.imagen(ticket, rifa, formato) devuelve { url, blob } con un JPG.
     ticket:  { numero, nombre, estado, codigo }   (codigo es opcional)
     formato: 'historia' (1080 x 1920) o 'boleto' (2000 x 720)
   ===================================================================== */
(function () {
  'use strict';

  var AZUL = '#004F8C', NOCHE = '#00345E', CIAN = '#6BC5D2', AMBAR = '#F6C667', CREMA = '#F9F9F4';
  var SITIO = 'https://rumbo.org.pe/rifa.html';
  var FOTO = 'assets/rifa/foto-ticket.jpg', LOGO = 'assets/rifa/logo-blanco.svg';
  var TITULO = 'Montserrat, system-ui, sans-serif', TEXTO = '"Open Sans", system-ui, sans-serif';

  function numero(n) { return String(n); }   // igual que en la hoja: 20001, 100001
  // La hoja de ventas está en mayúsculas: "ROSA PEÑA" se muestra como "Rosa Peña"
  function nombre(s) {
    s = String(s || '').trim();
    return s !== s.toUpperCase() ? s : s.toLowerCase().replace(/(^|[\s'-])(\S)/g, function (_, a, b) { return a + b.toUpperCase(); });
  }
  function enlace(t) { return SITIO + (t.codigo ? '?t=' + t.codigo : '?n=' + t.numero); }

  function fechaLarga(clave) {
    var s = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
      .format(new Date(clave + 'T12:00:00Z')).replace(',', '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------- Imágenes y fuentes ---------- */
  var cache = {};
  function cargar(src) {
    if (!cache[src]) {
      cache[src] = new Promise(function (ok) {
        var i = new Image();
        i.onload = function () { ok(i); };
        i.onerror = function () { delete cache[src]; ok(null); };   // el ticket sale igual, sin esa imagen
        i.src = src;
      });
    }
    return cache[src];
  }
  function fuentes() {
    if (!document.fonts) return Promise.resolve();
    return Promise.all(['italic 800 40px Montserrat', '800 40px Montserrat', '700 40px Montserrat', '400 40px "Open Sans"', '600 40px "Open Sans"']
      .map(function (f) { return document.fonts.load(f, 'áN°').catch(function () {}); }));
  }

  /* ---------- Trazos ---------- */
  // Borde de papel rasgado. Siempre sale igual porque el azar parte de una semilla fija.
  function rasgado(largo, semilla) {
    var s = semilla, p = [], deriva = 0;
    function azar() { s = (s * 16807) % 2147483647; return s / 2147483647 - .5; }
    for (var d = 0; d <= largo + 14; d += 9 + azar() * 6) {
      deriva = deriva * .93 + azar() * 13;
      p.push([d, deriva + azar() * 7]);
    }
    p.push([largo + 40, 0]);
    return p;
  }
  // Recorta la parte que está después (lado 1) o antes (lado -1) de un corte vertical u horizontal.
  function zona(c, eje, corte, largo, fin, semilla) {
    c.beginPath();
    var p = rasgado(largo, semilla);
    if (eje === 'x') { c.moveTo(fin, -10); p.forEach(function (q) { c.lineTo(corte + q[1], q[0] - 10); }); c.lineTo(fin, largo + 40); }
    else { c.moveTo(-10, fin); p.forEach(function (q) { c.lineTo(q[0] - 10, corte + q[1]); }); c.lineTo(largo + 40, fin); }
    c.closePath();
  }
  function cubrir(c, img, x, y, w, h, fx, fy, fw) { // recorte de la foto que empieza en (fx, fy) con ancho fw (de 0 a 1)
    var sw = img.width * fw, sh = sw * h / w;
    c.drawImage(img, img.width * fx, img.height * fy, sw, sh, x, y, w, h);
  }
  function caja(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  // Escribe achicando la letra si no entra en el ancho
  function txt(c, s, x, y, o) {
    var t = o.t;
    c.fillStyle = o.color || '#fff'; c.textAlign = o.al || 'left'; c.textBaseline = 'alphabetic';
    if ('letterSpacing' in c) c.letterSpacing = (o.ls || 0) + 'px';
    do { c.font = (o.f || '700') + ' ' + t + 'px ' + (o.fam || TITULO); } while (o.max && c.measureText(s).width > o.max && (t -= 1) > 14);
    c.fillText(s, x, y);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  // Parte el lema en n líneas parejas
  function lineas(c, s, n) {
    var w = s.toUpperCase().split(/\s+/), mejor = null;
    if (w.length < n) return [w.join(' ')];
    (function probar(desde, partes) {
      if (partes.length === n - 1) {
        var l = partes.concat(w.slice(desde).join(' ')), m = Math.max.apply(null, l.map(function (x) { return x.length; }));
        if (!mejor || m < mejor.m) mejor = { m: m, l: l };
        return;
      }
      for (var i = desde + 1; i <= w.length - (n - 1 - partes.length); i++) probar(i, partes.concat(w.slice(desde, i).join(' ')));
    })(0, []);
    return mejor.l;
  }
  function qr(c, texto, x, y, lado) {
    var q = window.qrcode(0, 'M'); q.addData(texto); q.make();
    var n = q.getModuleCount(), pad = lado * .08, m = (lado - pad * 2) / n;
    c.fillStyle = '#fff'; caja(c, x, y, lado, lado, lado * .06); c.fill();
    c.fillStyle = NOCHE;
    for (var f = 0; f < n; f++) for (var k = 0; k < n; k++) {
      if (q.isDark(f, k)) c.fillRect(x + pad + k * m, y + pad + f * m, m + .6, m + .6);
    }
  }
  function sello(c, t, x, y, ancho) {
    if (t.estado === 'pagado') return;
    var anulado = t.estado === 'anulado';
    c.save(); c.translate(x, y); c.rotate(-.07);
    c.fillStyle = anulado ? '#C0392B' : AMBAR;
    caja(c, -ancho / 2, -ancho * .1, ancho, ancho * .2, ancho * .03); c.fill();
    txt(c, anulado ? 'ANULADO' : t.estado === 'muestra' ? 'MUESTRA' : 'PAGO PENDIENTE', 0, ancho * .036, { t: ancho * .1, f: '800', al: 'center', color: anulado ? '#fff' : NOCHE });
    c.restore();
  }
  function fondo(c, W, H) {
    var g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, AZUL); g.addColorStop(1, NOCHE);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  // Papel rasgado: borde claro detrás y el color encima
  function papel(c, eje, corte, largo, fin, semilla, pintar, borde) {
    c.save(); zona(c, eje, corte - 9, largo, fin, semilla + 7); c.fillStyle = borde; c.fill(); c.restore();
    c.save(); zona(c, eje, corte, largo, fin, semilla); c.clip(); pintar(); c.restore();
  }
  function foto(c, img, x, y, w, h, fx, fy, fw, vertical) {
    if (img) cubrir(c, img, x, y, w, h, fx, fy, fw); else { c.fillStyle = CIAN; c.fillRect(x, y, w, h); }
    c.fillStyle = 'rgba(0,79,140,.22)'; c.fillRect(x, y, w, h);
    var g = vertical ? c.createLinearGradient(0, y, 0, y + h) : c.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(0,52,94,.78)'); g.addColorStop(.38, 'rgba(0,52,94,.05)'); g.addColorStop(1, 'rgba(0,79,140,.5)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
  }
  function dato(c, etiqueta, valor, x, y, k, max) {
    txt(c, etiqueta, x, y, { t: 21 * k, f: '400', fam: TEXTO, color: CIAN });
    txt(c, valor, x, y + 38 * k, { t: 31 * k, f: '700', max: max });
  }
  var ORDEN = { 1: '1er premio', 2: '2do premio', 3: '3er premio' };
  function premio(p) { return ORDEN[p.puesto] || p.puesto + '° premio'; }

  /* ---------- Formato boleto (horizontal, como el de la 1ra rifa) ---------- */
  function boleto(c, t, r, a) {
    var W = 2000, H = 720, X = 640, FIN = 1530;
    fondo(c, W, H);
    // La foto va a la izquierda del corte
    c.save(); zona(c, 'x', 588, H, -20, 53); c.fillStyle = CIAN; c.fill(); c.restore();
    c.save(); zona(c, 'x', 577, H, -20, 41); c.clip(); foto(c, a.foto, 0, 0, 640, H, .33, .285, .47); c.restore();
    if (a.logo) c.drawImage(a.logo, 34, 24, 300, 80);

    txt(c, r.nombre.toUpperCase(), X, 78, { t: 27, f: '700', color: AMBAR, ls: 3, max: 840 });
    var l = lineas(c, r.lema, 2), tam = 74;
    l.forEach(function (s) { c.font = 'italic 800 ' + tam + 'px ' + TITULO; while (c.measureText(s).width > 850 && tam > 30) c.font = 'italic 800 ' + (--tam) + 'px ' + TITULO; });
    l.forEach(function (s, i) { txt(c, s, X - 3, 160 + i * tam * 1.06, { t: tam, f: 'italic 800' }); });

    txt(c, 'Ticket a nombre de', X, 306, { t: 21, f: '400', fam: TEXTO, color: CIAN });
    txt(c, t.nombre, X, 356, { t: 44, f: '700', max: 840 });

    dato(c, 'Gran sorteo', fechaLarga(r.fecha) + (r.hora ? ', ' + r.hora : ''), X, 416, 1, 400);
    dato(c, 'En vivo por ' + r.canal, r.cuenta, X + 430, 416, 1, 230);
    dato(c, 'Aporte solidario', window.RUMBO.soles(r.precio), X + 690, 416, 1, 160);

    c.fillStyle = 'rgba(107,197,210,.45)'; c.fillRect(X, 488, 850, 2);
    r.premios.slice(0, 3).forEach(function (p, i) {
      var x = X + i * 288, img = a.premios[i];
      if (img) c.drawImage(img, x, 536, 116, 116);
      txt(c, premio(p), x + 128, 580, { t: 21, f: '700', color: AMBAR });
      txt(c, p.nombre, x + 128, 608, { t: 19, f: '600', fam: TEXTO, max: 150 });
      txt(c, p.detalle, x + 128, 633, { t: 19, f: '400', fam: TEXTO, max: 150 });
    });

    papel(c, 'x', FIN, H, W + 20, 97, function () { c.fillStyle = CIAN; c.fillRect(FIN - 60, 0, W, H); }, CREMA);
    var cx = (FIN + W) / 2 + 8;
    qr(c, enlace(t), cx - 170, 62, 340);
    txt(c, 'Escanea para validar tu ticket', cx, 446, { t: 22, f: '600', fam: TEXTO, al: 'center', color: NOCHE });
    txt(c, 'N°', cx, 520, { t: 34, f: '700', al: 'center', color: NOCHE });
    txt(c, numero(t.numero), cx, 606, { t: 88, f: '800', al: 'center', color: NOCHE });
    txt(c, 'Transforma tu futuro', cx, 668, { t: 24, f: 'italic 600', al: 'center', color: AZUL });
    sello(c, t, cx, 34, 270);
  }

  /* ---------- Formato historia (vertical, para celular e Instagram) ---------- */
  function historia(c, t, r, a) {
    var W = 1080, H = 1920, X = 76;
    fondo(c, W, H);
    c.save(); zona(c, 'y', 572, W, -20, 53); c.fillStyle = CIAN; c.fill(); c.restore();
    c.save(); zona(c, 'y', 560, W, -20, 41); c.clip(); foto(c, a.foto, 0, 0, W, 620, .24, .27, .7, true); c.restore();
    if (a.logo) c.drawImage(a.logo, X - 12, 56, 390, 104);

    txt(c, r.nombre.toUpperCase(), X, 668, { t: 32, f: '700', color: AMBAR, ls: 3, max: 920 });
    var l = lineas(c, r.lema, 2), tam = 92;
    l.forEach(function (s) { c.font = 'italic 800 ' + tam + 'px ' + TITULO; while (c.measureText(s).width > 928 && tam > 34) c.font = 'italic 800 ' + (--tam) + 'px ' + TITULO; });
    l.forEach(function (s, i) { txt(c, s, X - 3, 762 + i * tam * 1.08, { t: tam, f: 'italic 800' }); });

    txt(c, 'Ticket a nombre de', X, 926, { t: 28, f: '400', fam: TEXTO, color: CIAN });
    txt(c, t.nombre, X, 988, { t: 56, f: '700', max: 928 });

    dato(c, 'Gran sorteo', fechaLarga(r.fecha) + (r.hora ? ', ' + r.hora : ''), X, 1058, 1.25, 440);
    dato(c, 'En vivo por ' + r.canal, r.cuenta, X + 474, 1058, 1.25, 230);
    dato(c, 'Aporte', window.RUMBO.soles(r.precio), X + 782, 1058, 1.25, 146);

    c.fillStyle = 'rgba(107,197,210,.45)'; c.fillRect(X, 1146, 928, 2);
    r.premios.slice(0, 3).forEach(function (p, i) {
      var cx = X + 155 + i * 309, img = a.premios[i];
      if (img) c.drawImage(img, cx - 88, 1170, 176, 176);
      txt(c, premio(p), cx, 1384, { t: 28, f: '700', color: AMBAR, al: 'center' });
      txt(c, p.nombre, cx, 1420, { t: 25, f: '600', fam: TEXTO, al: 'center', max: 292 });
      txt(c, p.detalle, cx, 1453, { t: 25, f: '400', fam: TEXTO, al: 'center', max: 292 });
    });

    papel(c, 'y', 1508, W, H + 20, 97, function () { c.fillStyle = CIAN; c.fillRect(0, 1440, W, H); }, CREMA);
    qr(c, enlace(t), X, 1552, 312);
    txt(c, 'N°', X + 356, 1620, { t: 44, f: '700', color: NOCHE });
    txt(c, numero(t.numero), X + 350, 1738, { t: 134, f: '800', color: NOCHE, max: 580 });
    txt(c, 'Escanea para validar tu ticket', X + 356, 1798, { t: 28, f: '600', fam: TEXTO, color: NOCHE });
    txt(c, 'Transforma tu futuro', X + 356, 1848, { t: 30, f: 'italic 600', color: AZUL });
    sello(c, t, X + 720, 1590, 330);
  }

  // JPG para descargar y compartir. PNG para copiar: es lo único que acepta el portapapeles.
  // formato: 'historia' (vertical), 'boleto' (horizontal) o 'qr'
  function imagen(t, r, formato, tipo) {
    if (formato === 'qr') return soloQR(t);
    return Promise.all([cargar(FOTO), cargar(LOGO), Promise.all(r.premios.slice(0, 3).map(function (p) { return cargar(p.imagen); })), fuentes()])
      .then(function (x) {
        var v = formato === 'historia', cv = document.createElement('canvas');
        cv.width = v ? 1080 : 2000; cv.height = v ? 1920 : 720;
        (v ? historia : boleto)(cv.getContext('2d'), t, r, { foto: x[0], logo: x[1], premios: x[2] });
        return new Promise(function (ok, mal) {
          cv.toBlob(function (b) { if (b) ok({ blob: b, url: URL.createObjectURL(b) }); else mal(new Error('No se pudo crear la imagen del ticket.')); }, tipo || 'image/jpeg', .92);
        });
      });
  }

  // Solo el QR, en PNG
  function soloQR(t) {
    var cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.width = 800; cv.height = 900;
    c.fillStyle = '#fff'; c.fillRect(0, 0, 800, 900);
    return fuentes().then(function () {
      qr(c, enlace(t), 20, 10, 760);
      txt(c, 'N° ' + numero(t.numero), 400, 850, { t: 76, f: '800', al: 'center', color: NOCHE });
      return new Promise(function (ok, mal) { cv.toBlob(function (b) { if (b) ok({ blob: b, url: URL.createObjectURL(b) }); else mal(new Error('No se pudo crear el QR.')); }, 'image/png'); });
    });
  }

  window.RifaTicket = { imagen: imagen, soloQR: soloQR, nombre: nombre, enlace: enlace, numero: numero, fechaLarga: fechaLarga, premio: premio, SITIO: SITIO };
})();
