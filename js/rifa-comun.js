/* =====================================================================
   RUMBO · Rifa: lo que comparten rifa.html (compradores) y
   rifa-equipo.html (generador). Los datos viven en Supabase
   (supabase/sql/04_rifa.sql). Con ?demo=1 se guardan solo en el navegador.
   ===================================================================== */
(function () {
  'use strict';
  var R = window.RUMBO, T = window.RifaTicket, esc = R.esc;
  var $ = function (s, c) { return (c || document).querySelector(s); };

  // Se muestra mientras responde la base de datos, o si no responde.
  var RESPALDO = {
    nombre: 'Rifa solidaria 2026', lema: 'Este boleto puede cambiar un rumbo',
    fecha: '2027-01-01', hora: '', canal: 'Instagram', cuenta: '@rumbo.ong',
    canal_url: 'https://www.instagram.com/rumbo.ong/', precio: 5,
    premios: [
      { puesto: 1, nombre: 'Vaso Fluye Cup Pro', detalle: '590 ml', imagen: 'assets/rifa/premio-1.png', ganador: null },
      { puesto: 2, nombre: 'Power Bank Xiaomi', detalle: '20000 mAh', imagen: 'assets/rifa/premio-2.png', ganador: null },
      { puesto: 3, nombre: 'Audífonos HONOR', detalle: 'Choice Earbuds X7 Lite', imagen: 'assets/rifa/premio-3.png', ganador: null }
    ]
  };
  var ESTADO = { pagado: 'Pagado', pendiente: 'Pago pendiente', anulado: 'Anulado' };
  var C = { rifa: RESPALDO };   // C.rifa: la rifa activa

  /* =================================================================
     Datos: Supabase, o el navegador en modo demostración
     ================================================================= */
  function falla(m) {
    m = String(m || '');
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión. Revisa tu internet e intenta de nuevo.';
    if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/rifa_(eliminar|renumerar)/i.test(m)) return 'Para esto falta ejecutar 05_rifa_eliminar.sql en Supabase.';
    if (/rifa_(guardar_(promotores|areas|ajustes)|ajustes|promotores|equipo)/i.test(m)) return 'Para esto falta ejecutar 07_rifa_configuracion.sql en Supabase.';
    if (/could not find the function|does not exist|schema cache/i.test(m)) return 'La rifa aún no está conectada a la base de datos. Falta ejecutar 04_rifa.sql en Supabase.';
    if (/row-level security|permission denied/i.test(m)) return 'No tienes permiso para hacer esto.';
    return m.replace(/\b0+(?=[1-9])/g, '');   // la base escribe 020001 y la web 20001
  }
  function q(p) { return p.then(function (r) { if (r.error) throw new Error(falla(r.error.message)); return r.data; }); }

  var NUBE = {
    rpc: function (n, p) { return R.rpc(n, p).catch(function (e) { throw new Error(falla(e.message)); }); }
  };

  var DEMO = (function () {
    var K = 'rumbo-rifa-demo-6', d = null;
    function clave(p) { var s = p, abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; for (var i = 0; i < 11; i++) s += abc[Math.floor(Math.random() * 31)]; return s; }
    function guardar() { try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) { /* sin almacenamiento */ } }
    function agregar(p, n) {
      var compra = clave('C'), out = [];
      for (var i = 0; i < p.cantidad; i++) out.push({ numero: n + i, codigo: clave('T'), compra: compra, nombres: p.nombres, apellidos: p.apellidos, whatsapp: String(p.whatsapp || '').replace(/\D/g, ''), red_social: p.red_social || '', promotor: p.promotor || '', area: p.area || '', fecha_venta: p.fecha_venta || R.F.hoy(), estado: p.estado, metodo_pago: p.metodo_pago, creado_por: 'd0', miembros: { nombre: 'Junior Julón' } });
      d.tickets = d.tickets.concat(out).sort(function (a, b) { return a.numero - b.numero; });
      guardar();
      return out;
    }
    try { d = JSON.parse(localStorage.getItem(K)); } catch (e) { /* sin almacenamiento */ }
    if (!d || !d.tickets) {
      d = { evento: JSON.parse(JSON.stringify(RESPALDO)), tickets: [] };
      d.ajustes = { areas: ['General', 'General & Finanzas', 'Marketing', 'Operaciones'], pagos: ['YAPE', 'PLIN', 'EFECTIVO', 'BANCO'], mensaje: '' };
      d.promotores = [{ miembro_id: 'd0', promotor: true, area: 'General & Finanzas', desde: 10001 }, { miembro_id: 'd1', promotor: true, area: 'General', desde: 20001 }];
      agregar({ nombres: 'María Elena', apellidos: 'García Quispe', whatsapp: '900000001', red_social: 'maria.ejemplo', promotor: 'Sheyla Campos', area: 'General', cantidad: 3, estado: 'pagado', metodo_pago: 'YAPE' }, 20001);
      agregar({ nombres: 'José Luis', apellidos: 'Núñez Ramos', whatsapp: '900000002', promotor: 'Junior Julón', area: 'Finanzas', cantidad: 1, estado: 'pendiente', metodo_pago: '' }, 20004);
      agregar({ nombres: 'Ana Lucía', apellidos: 'Torres Vega', whatsapp: '900000003', promotor: 'Sheyla Campos', area: 'General', cantidad: 2, estado: 'pagado', metodo_pago: 'PLIN' }, 20005);
    }
    function norma(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
    function coincide(b, t) { var p = norma(t).split(' '); return norma(b).length >= 2 && norma(b).split(' ').every(function (x) { return p.indexOf(x) >= 0; }); }
    function corto(t) { return t.nombres.trim().split(/\s+/)[0] + t.apellidos.trim().split(/\s+/).map(function (x) { return ' ' + x[0].toUpperCase() + '.'; }).join(''); }
    function publico(t) { return { numero: t.numero, estado: t.estado, nombre: corto(t) }; }
    var fn = {
      rifa_publica: function () {
        var e = JSON.parse(JSON.stringify(d.evento));
        e.premios.forEach(function (p) { var t = d.tickets.find(function (x) { return x.numero === p.ganador; }); p.ganador_nombre = t ? corto(t) : null; });
        return e;
      },
      rifa_buscar_numero: function (p) { return d.tickets.filter(function (t) { return t.numero === p.p_numero; }).map(publico); },
      rifa_buscar_nombre: function (p) { return d.tickets.filter(function (t) { return t.estado !== 'anulado' && coincide(p.p_nombres, t.nombres) && coincide(p.p_apellidos, t.apellidos); }).map(publico); },
      rifa_ver_codigo: function (p) {
        return d.tickets.filter(function (t) { return t.codigo === p.p_codigo || (t.compra === p.p_codigo && t.estado !== 'anulado'); })
          .map(function (t) { return { numero: t.numero, estado: t.estado, codigo: t.codigo, nombre: t.nombres + ' ' + t.apellidos }; });
      },
      rifa_generar: function (x) {
        var p = x.p, n = Number(p.desde) || (d.tickets.length ? d.tickets[d.tickets.length - 1].numero : 10000) + 1;
        var ocupado = d.tickets.filter(function (t) { return t.numero >= n && t.numero < n + p.cantidad; });
        if (ocupado.length) throw new Error('Ya están ocupados: ' + ocupado.map(function (t) { return T.numero(t.numero); }).join(', '));
        return agregar(p, n);
      },
      rifa_importar: function (x) {
        var hay = {}, compras = {}, out = [];
        d.tickets.forEach(function (t) { hay[t.numero] = 1; });
        x.p.forEach(function (f) {
          if (hay[f.numero]) return;
          var k = norma(f.nombres) + '|' + norma(f.apellidos) + '|' + f.whatsapp;
          compras[k] = compras[k] || clave('C');
          out.push(Object.assign({}, f, { miembros: { nombre: 'Junior Julón' }, codigo: clave('T'), compra: compras[k], estado: f.metodo_pago ? 'pagado' : 'pendiente', fecha_venta: f.fecha_venta || R.F.hoy() }));
        });
        d.tickets = d.tickets.concat(out).sort(function (a, b) { return a.numero - b.numero; });
        guardar();
        return out;
      },
      rifa_renumerar: function (x) {
        var t = d.tickets.find(function (y) { return y.numero === x.p_de; });
        if (d.tickets.some(function (y) { return y.numero === x.p_a; })) throw new Error('El número ' + x.p_a + ' ya está ocupado.');
        t.numero = x.p_a;
        d.tickets.sort(function (a, b) { return a.numero - b.numero; });
        guardar();
      },
      rifa_eliminar: function (x) {
        var g = d.evento.premios.filter(function (p) { return x.p_numeros.indexOf(p.ganador) >= 0; });
        if (g.length) throw new Error('Este ticket figura como ganador y no se puede eliminar: ' + g.map(function (p) { return p.ganador; }).join(', '));
        var antes = d.tickets.length;
        d.tickets = d.tickets.filter(function (t) { return x.p_numeros.indexOf(t.numero) < 0; });
        guardar();
        return antes - d.tickets.length;
      },
      rifa_guardar_promotores: function (x) {
        d.promotores = x.p.map(function (f) {
          d.tickets.forEach(function (t) { if ((f.tickets || []).indexOf(t.numero) >= 0) t.area = f.area; });
          return { miembro_id: f.miembro_id, promotor: f.promotor, area: f.area, desde: f.desde };
        });
        guardar();
      },
      rifa_guardar_areas: function (x) {
        var a = {}, vistas = {};
        x.p.forEach(function (f) { if (f.antes) a[norma(f.antes)] = f.nombre; });
        d.promotores.concat(d.tickets).forEach(function (o) { o.area = a[norma(o.area)] || o.area; });
        d.ajustes.areas = x.p.map(function (f) { return f.nombre; }).filter(function (n) { return !vistas[norma(n)] && (vistas[norma(n)] = 1); });
        guardar();
      },
      rifa_guardar_ajustes: function (x) { Object.assign(d.ajustes, x.p); guardar(); },
      rifa_guardar_evento: function (x) {
        var p = x.p, mal = Object.keys(p.ganadores).filter(function (k) { return p.ganadores[k] && !d.tickets.some(function (t) { return t.numero === p.ganadores[k] && t.estado === 'pagado'; }); });
        if (mal.length) throw new Error('No hay un ticket pagado con este número: ' + mal.map(function (k) { return p.ganadores[k]; }).join(', '));
        d.evento.fecha = p.fecha || d.evento.fecha; d.evento.hora = p.hora; d.evento.precio = p.precio || d.evento.precio;
        ['nombre', 'lema', 'canal', 'cuenta', 'canal_url'].forEach(function (k) { d.evento[k] = p[k] || d.evento[k]; });
        d.evento.premios.forEach(function (y) { Object.assign(y, (p.premios || {})[y.puesto]); y.ganador = p.ganadores[y.puesto]; });
        guardar();
      }
    };
    var equipo = ['Junior Julón', 'Sheyla Campos', 'Mariana Martínez', 'Carla Valderrama'].map(function (n, i) { return { id: 'd' + i, nombre: n, activo: i < 3 }; });
    var yo = { id: 'd0', nombre: 'Junior Julón', es_coordinador: true };
    return {
      rpc: function (n, p) { return new Promise(function (ok) { ok(fn[n](p || {})); }); },
      equipo: function () { return Promise.resolve(equipo); },
      promotores: function () { return Promise.resolve(JSON.parse(JSON.stringify(d.promotores))); },
      ajustes: function () { return Promise.resolve(JSON.parse(JSON.stringify(d.ajustes))); },
      sesion: function () { return Promise.resolve(null); }, entrar: function () { return Promise.resolve(yo); }, salir: function () { return Promise.resolve(); },
      tickets: function () { return Promise.resolve(d.tickets.slice()); },
      cambiar: function (t, c) { Object.assign(d.tickets.find(function (x) { return x.numero === t.numero; }), c); guardar(); return Promise.resolve(); }
    };
  })();
  var D = R.demo ? DEMO : NUBE;

  /* =================================================================
     Imagen del ticket: mostrar, descargar y compartir
     ================================================================= */
  function archivo(t, formato) { return (formato === 'qr' ? 'qr-rumbo-' : 'ticket-rumbo-') + T.numero(t.numero) + (formato === 'qr' ? '.png' : '.jpg'); }
  function bajar(img, nombre) {
    var a = document.createElement('a');
    a.href = img.url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  }
  function poner(cont, t, formato) {
    var turno = cont._turno = (cont._turno || 0) + 1;
    return T.imagen(t, C.rifa, formato).then(function (i) {
      if (turno !== cont._turno) { URL.revokeObjectURL(i.url); return i; } // ya se pidió otra vista
      var viejo = cont.dataset.url;
      cont.innerHTML = '<img src="' + i.url + '" alt="' + (formato === 'qr' ? 'Código QR del ticket ' : 'Ticket número ') + T.numero(t.numero) + ' a nombre de ' + esc(t.nombre) + '">';
      cont.dataset.url = i.url;
      if (viejo) URL.revokeObjectURL(viejo);
      return i;
    });
  }
  function descargar(t, formato) {
    return T.imagen(t, C.rifa, formato || 'historia').then(function (i) { bajar(i, archivo(t, formato)); setTimeout(function () { URL.revokeObjectURL(i.url); }, 20000); })
      .catch(function (e) { R.toast(e.message, 'error'); });
  }
  // Copia una imagen para pegarla en WhatsApp. crear() devuelve el PNG o su promesa: se entrega
  // la promesa al portapapeles porque Safari solo deja copiar en el mismo toque.
  function copiarImagen(crear, boton) {
    if (!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) return R.toast('Este navegador no permite copiar imágenes. Descárgala y envíala.', 'error');
    ocupado(boton, true);
    var copia;
    try { copia = navigator.clipboard.write([new ClipboardItem({ 'image/png': Promise.resolve(crear()) })]); } catch (e) { copia = Promise.reject(e); }
    copia.then(function () { R.toast('Imagen copiada. Pégala en el chat de WhatsApp.'); })
      .catch(function () { R.toast('No se pudo copiar la imagen. Descárgala y envíala.', 'error'); })
      .then(function () { ocupado(boton, false); });
  }
  function cargarImg(url) {
    return new Promise(function (ok, mal) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = mal; i.src = url; });
  }
  // El portapapeles guarda una sola imagen: varios tickets se juntan en una
  function juntar(l, formato) {
    return l.reduce(function (p, t) {
      return p.then(function (hechas) {
        return T.imagen(t, C.rifa, formato).then(function (i) { return cargarImg(i.url).then(function (m) { URL.revokeObjectURL(i.url); return hechas.concat(m); }); });
      });
    }, Promise.resolve([])).then(function (ims) {
      var n = ims.length, cols = formato === 'boleto' ? (n < 5 ? 1 : 2) : n < 4 ? n : n === 4 ? 2 : n < 7 ? 3 : 4, sep = 40;
      var w = ims[0].naturalWidth, h = ims[0].naturalHeight, an = cols * (w + sep) + sep, al = Math.ceil(n / cols) * (h + sep) + sep;
      var k = Math.min(1, Math.sqrt(14e6 / (an * al))), cv = document.createElement('canvas'), c = cv.getContext('2d'); // iPhone no admite más de 16 millones de píxeles
      cv.width = Math.round(an * k); cv.height = Math.round(al * k);
      c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.scale(k, k);
      ims.forEach(function (m, i) { c.drawImage(m, sep + (i % cols) * (w + sep), sep + Math.floor(i / cols) * (h + sep)); });
      return new Promise(function (ok, mal) { cv.toBlob(function (b) { if (b) ok(b); else mal(new Error('No se pudo juntar los tickets.')); }, 'image/png'); });
    });
  }
  function copiar(l, formato, boton) {
    l = [].concat(l);
    copiarImagen(function () {
      return l.length > 1 ? juntar(l, formato) : T.imagen(l[0], C.rifa, formato, 'image/png').then(function (i) { URL.revokeObjectURL(i.url); return i.blob; });
    }, boton);
  }
  // Mismo destino que el pop-up de la web (js/main.js): en celular abre la app; en computadora va
  // directo a WhatsApp Web y reusa la pestaña que ya abrió.
  // Sin número, WhatsApp deja elegir el chat.
  function esCelular() {
    var ua = navigator.userAgent || '';
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }
  function enlaceWsp(numero, texto) {
    var n = String(numero || '').replace(/\D/g, ''), x = encodeURIComponent(texto);
    return esCelular() ? { href: 'https://wa.me/' + n + '?text=' + x, target: '_blank', rel: 'noopener' } :
      { href: 'https://web.whatsapp.com/send?' + (n ? 'phone=' + n + '&' : '') + 'text=' + x, target: 'rumbo-whatsapp', rel: '' };
  }
  function wsp(numero, texto) { var a = enlaceWsp(numero, texto); return 'href="' + esc(a.href) + '" target="' + a.target + '" rel="' + a.rel + '"'; }
  // Prepara el archivo antes del toque: iPhone solo deja compartir justo al tocar.
  function puedeCompartir() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] })); } catch (e) { return false; }
  }
  function compartir(t, blob) {
    navigator.share({ files: [new File([blob], archivo(t), { type: 'image/jpeg' })] })
      .catch(function (e) { if (e.name !== 'AbortError') R.toast('No se pudo compartir. Descarga el ticket y envíalo.', 'error'); });
  }
  function ocupado(b, si) {
    if (!b) return;
    if (si) { b._h = b.innerHTML; b.disabled = true; b.innerHTML = '<span class="spin" aria-hidden="true"></span> Un momento'; }
    else { b.disabled = false; if (b._h) b.innerHTML = b._h; }
  }
  function cuantos(n) { return n === 1 ? '1 ticket' : n + ' tickets'; }

  C.cargarEvento = function () { return D.rpc('rifa_publica', {}).then(function (e) { if (e) C.rifa = e; }); };
  C.D = D;
  C.RESPALDO = RESPALDO;
  C.ESTADO = ESTADO;
  C.falla = falla;
  C.q = q;
  C.archivo = archivo;
  C.bajar = bajar;
  C.poner = poner;
  C.descargar = descargar;
  C.copiar = copiar;
  C.enlaceWsp = enlaceWsp;
  C.wsp = wsp;
  C.puedeCompartir = puedeCompartir;
  C.compartir = compartir;
  C.ocupado = ocupado;
  C.cuantos = cuantos;
  window.RIFA = C;
})();
