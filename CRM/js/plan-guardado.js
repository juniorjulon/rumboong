/* =====================================================================
   RUMBO CRM · Planificación: guardado
   Dos formas de guardar, con la misma forma de uso:
   - GitHub: un archivo JSON en la rama crm-datos del repositorio de la web.
     Cada guardado es una versión (commit) con su mensaje.
   - Modo de prueba (?local=1): solo en este navegador.
   La clave de GitHub la escribe cada persona y vive solo en su navegador.
   ===================================================================== */
(function (C) {
  'use strict';

  var GH = C.GH = {
    dueno: 'juniorjulon',
    repo: 'rumboong',
    rama: 'crm-datos',
    ruta: 'CRM/datos/planificacion-2027.json'
  };

  function falla(codigo, mensaje) { var e = new Error(mensaje || codigo); e.codigo = codigo; return e; }

  // Texto ↔ base64 respetando tildes y eñes (UTF-8)
  function aBase64(texto) {
    var bytes = new TextEncoder().encode(texto), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function deBase64(b64) {
    var bin = atob(String(b64 || '').replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function aTexto(datos) { return JSON.stringify(datos, null, 1) + '\n'; }

  // ── Clave de GitHub en este navegador ────────────────────────────────
  var LLAVE = 'rcrm-clave-github';
  C.claveGuardada = function () {
    try { return sessionStorage.getItem(LLAVE) || localStorage.getItem(LLAVE) || ''; } catch (e) { return ''; }
  };
  C.guardarClave = function (clave, recordar) {
    try {
      sessionStorage.setItem(LLAVE, clave);
      if (recordar) localStorage.setItem(LLAVE, clave); else localStorage.removeItem(LLAVE);
    } catch (e) { /* sin almacenamiento: dura mientras la pestaña esté abierta */ }
  };
  C.borrarClave = function () {
    try { sessionStorage.removeItem(LLAVE); localStorage.removeItem(LLAVE); } catch (e) { /* nada */ }
  };

  // ── Modo de prueba: guarda en este navegador ─────────────────────────
  C.crearLocal = function () {
    var PLAN = 'rcrm-prueba-plan-2027', HIST = 'rcrm-prueba-hist-2027';
    function leer(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
    return {
      modo: 'local',
      enlaceHistorial: '',
      verificar: function () { return Promise.resolve({ login: 'Modo de prueba', puedeEditar: true }); },
      cargar: function () {
        var g = leer(PLAN);
        return Promise.resolve(g ? { datos: g.datos, version: g.version } : { datos: null, version: null });
      },
      guardar: function (datos, base, mensaje) {
        var g = leer(PLAN);
        if ((g && g.version !== base) || (!g && base)) return Promise.reject(falla('choque'));
        var version = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        try {
          localStorage.setItem(PLAN, JSON.stringify({ datos: datos, version: version }));
          var h = leer(HIST) || [];
          h.unshift({ id: version, fecha: new Date().toISOString(), autor: 'Modo de prueba', mensaje: mensaje, datos: datos });
          localStorage.setItem(HIST, JSON.stringify(h.slice(0, 15)));
        } catch (e) {
          return Promise.reject(falla('espacio', 'El navegador no tiene espacio para guardar.'));
        }
        return Promise.resolve({ version: version });
      },
      revisar: function (base) {
        var g = leer(PLAN);
        return Promise.resolve(g && g.version !== base ? { cambio: true, datos: g.datos, version: g.version } : { cambio: false });
      },
      versiones: function () {
        return Promise.resolve((leer(HIST) || []).map(function (v) { return { id: v.id, fecha: v.fecha, autor: v.autor, mensaje: v.mensaje }; }));
      },
      leerVersion: function (id) {
        var v = (leer(HIST) || []).filter(function (x) { return x.id === id; })[0];
        return v ? Promise.resolve(v.datos) : Promise.reject(falla('no-existe'));
      },
      versionActual: function () { var g = leer(PLAN); return Promise.resolve(g ? g.version : null); }
    };
  };

  // ── GitHub ───────────────────────────────────────────────────────────
  C.crearGitHub = function (clave) {
    var base = 'https://api.github.com/repos/' + GH.dueno + '/' + GH.repo;
    var rutaUrl = GH.ruta.split('/').map(encodeURIComponent).join('/');
    var ramaLista = false, ramaPrincipal = 'main', etag = null;

    function api(url, o) {
      o = o || {};
      var h = { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + clave };
      if (o.etag) h['If-None-Match'] = o.etag;
      if (o.cuerpo) h['Content-Type'] = 'application/json';
      return fetch(url.indexOf('https://') === 0 ? url : base + url, {
        method: o.metodo || 'GET', headers: h, cache: 'no-store',
        body: o.cuerpo ? JSON.stringify(o.cuerpo) : undefined
      }).catch(function () { throw falla('red'); }).then(function (r) {
        if (r.status === 304) return { estado: 304, datos: null, r: r };
        return r.text().then(function (t) {
          var d = null;
          try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
          if (r.ok) return { estado: r.status, datos: d, r: r };
          var msg = (d && d.message) || '';
          if (r.status === 401) throw falla('clave', msg);
          if ((r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0') throw falla('limite', msg);
          if (r.status === 403) throw falla('permiso', msg);
          if (r.status === 404) throw falla('no-existe', msg);
          if (r.status === 409 || (r.status === 422 && /sha/i.test(msg))) throw falla('choque', msg);
          throw falla('otro', msg || ('Respuesta ' + r.status));
        });
      });
    }

    function leerArchivo(ref) {
      return api('/contents/' + rutaUrl + '?ref=' + encodeURIComponent(ref)).then(function (r) {
        var d = r.datos;
        if (d && d.content) return { r: r, version: d.sha, datos: JSON.parse(deBase64(d.content)) };
        // Archivos de más de 1 MB llegan sin contenido: se piden aparte
        return api('/git/blobs/' + d.sha).then(function (b) { return { r: r, version: d.sha, datos: JSON.parse(deBase64(b.datos.content)) }; });
      });
    }

    function asegurarRama() {
      if (ramaLista) return Promise.resolve();
      return api('/git/ref/heads/' + GH.rama).then(function () { ramaLista = true; }, function (e) {
        if (e.codigo !== 'no-existe') throw e;
        return api('/git/ref/heads/' + ramaPrincipal).then(function (r) {
          return api('/git/refs', { metodo: 'POST', cuerpo: { ref: 'refs/heads/' + GH.rama, sha: r.datos.object.sha } });
        }).then(function () { ramaLista = true; }, function (e2) {
          if (/exists/i.test(e2.message)) { ramaLista = true; return; }
          throw e2;
        });
      });
    }

    return {
      modo: 'github',
      enlaceHistorial: 'https://github.com/' + GH.dueno + '/' + GH.repo + '/commits/' + GH.rama + '/' + GH.ruta,
      verificar: function () {
        return Promise.all([api('https://api.github.com/user'), api('')]).then(function (rs) {
          var u = rs[0].datos || {}, repo = rs[1].datos || {};
          ramaPrincipal = repo.default_branch || 'main';
          return { login: u.login || '', nombre: u.name || u.login || '', puedeEditar: !!(repo.permissions && repo.permissions.push) };
        });
      },
      cargar: function () {
        return leerArchivo(GH.rama).then(function (x) {
          etag = x.r.r.headers.get('ETag');
          return { datos: x.datos, version: x.version };
        }, function (e) {
          if (e.codigo === 'no-existe') return { datos: null, version: null };
          throw e;
        });
      },
      guardar: function (datos, version, mensaje) {
        return asegurarRama().then(function () {
          var cuerpo = { message: mensaje, content: aBase64(aTexto(datos)), branch: GH.rama };
          if (version) cuerpo.sha = version;
          return api('/contents/' + rutaUrl, { metodo: 'PUT', cuerpo: cuerpo });
        }).then(function (r) {
          etag = null;
          return { version: r.datos.content.sha };
        });
      },
      // ¿Alguien más guardó? Con ETag, si no cambió nada GitHub responde 304 y no gasta el límite de consultas.
      revisar: function (versionActual) {
        return api('/contents/' + rutaUrl + '?ref=' + GH.rama, { etag: etag }).then(function (r) {
          if (r.estado === 304) return { cambio: false };
          etag = r.r.headers.get('ETag');
          var d = r.datos;
          if (!d || d.sha === versionActual) return { cambio: false };
          var datos = d.content ? JSON.parse(deBase64(d.content)) : null;
          if (!datos) return leerArchivo(GH.rama).then(function (x) { return { cambio: true, datos: x.datos, version: x.version }; });
          return { cambio: true, datos: datos, version: d.sha };
        }, function (e) {
          if (e.codigo === 'no-existe') return { cambio: false };
          throw e;
        });
      },
      versiones: function () {
        return api('/commits?sha=' + encodeURIComponent(GH.rama) + '&path=' + encodeURIComponent(GH.ruta) + '&per_page=30').then(function (r) {
          return (r.datos || []).map(function (c) {
            return { id: c.sha, fecha: c.commit.author.date, autor: (c.author && c.author.login) || c.commit.author.name, mensaje: c.commit.message };
          });
        }, function (e) {
          if (e.codigo === 'no-existe' || e.codigo === 'choque') return [];
          throw e;
        });
      },
      leerVersion: function (id) { return leerArchivo(id).then(function (x) { return x.datos; }); },
      versionActual: function () {
        return leerArchivo(GH.rama).then(function (x) { return x.version; }, function (e) {
          if (e.codigo === 'no-existe') return null;
          throw e;
        });
      }
    };
  };

  // ── Guardado automático ──────────────────────────────────────────────
  // Junta los cambios de unos segundos en un solo guardado y lo describe en el historial.
  var G = C.G = {
    adaptador: null, version: null, sucio: false, guardando: false, otraVez: false,
    etiquetas: [], espera: null, reintento: null, estado: 'ok', bloqueado: false,
    obtener: null, alEstado: null, alChoque: null, alFalla: null
  };

  function estado(e, texto) {
    G.estado = e;
    if (G.alEstado) G.alEstado(e, texto || '');
  }

  C.iniciarGuardado = function (o) {
    G.adaptador = o.adaptador;
    G.version = o.version || null;
    G.obtener = o.obtener;
    G.alEstado = o.alEstado;
    G.alChoque = o.alChoque;
    G.alFalla = o.alFalla;
    G.sucio = false; G.guardando = false; G.etiquetas = []; G.bloqueado = false;
    estado('ok');
  };

  C.marcarCambio = function (etiqueta) {
    if (G.bloqueado) return;
    G.sucio = true;
    if (etiqueta) G.etiquetas.push(etiqueta);
    estado('pendiente');
    clearTimeout(G.espera);
    G.espera = setTimeout(C.guardarYa, G.adaptador && G.adaptador.modo === 'local' ? 600 : 2500);
  };

  function mensajeVersion(etiquetas) {
    var unicas = etiquetas.filter(function (e, i) { return etiquetas.indexOf(e) === i; });
    var m = unicas.length === 1 ? unicas[0] : unicas.length + ' cambios. Último: ' + unicas[unicas.length - 1];
    if (!unicas.length) m = 'Guarda la planificación';
    return ('Planificación 2027: ' + m).slice(0, 180);
  }

  C.guardarYa = function () {
    clearTimeout(G.espera);
    if (!G.adaptador || !G.sucio || G.bloqueado) return Promise.resolve();
    if (G.guardando) { G.otraVez = true; return Promise.resolve(); }
    G.guardando = true;
    G.sucio = false;
    var etiquetas = G.etiquetas.splice(0);
    estado('guardando');
    var datos = G.obtener();
    return G.adaptador.guardar(datos, G.version, mensajeVersion(etiquetas)).then(function (r) {
      G.version = r.version;
      G.guardando = false;
      if (G.sucio || G.otraVez) { G.otraVez = false; clearTimeout(G.espera); G.espera = setTimeout(C.guardarYa, 800); estado('pendiente'); }
      else estado('ok');
    }, function (e) {
      G.guardando = false;
      G.otraVez = false;
      G.sucio = true;
      G.etiquetas = etiquetas.concat(G.etiquetas);
      if (e.codigo === 'choque') {
        G.bloqueado = true;
        estado('choque', 'Otra persona guardó cambios.');
        if (G.alChoque) G.alChoque();
        return;
      }
      if (e.codigo === 'clave' || e.codigo === 'permiso') {
        G.bloqueado = true;
        estado('error', e.codigo === 'clave' ? 'Tu clave venció o ya no es válida.' : 'Tu clave no permite guardar.');
        if (G.alFalla) G.alFalla(e.codigo);
        return;
      }
      var seg = e.codigo === 'limite' ? 120 : 20;
      estado('error', (e.codigo === 'red' ? 'Sin conexión.' : e.codigo === 'limite' ? 'GitHub pidió una pausa.' : 'No pudimos guardar.') + ' Reintentaremos en ' + seg + ' segundos.');
      clearTimeout(G.reintento);
      G.reintento = setTimeout(C.guardarYa, seg * 1000);
      if (G.alFalla) G.alFalla(e.codigo);
    });
  };

  C.hayPendientes = function () { return G.sucio || G.guardando; };

  // Tras un choque: guardar encima (con la versión más reciente) o descartar lo propio
  C.forzarGuardado = function () {
    return G.adaptador.versionActual().then(function (v) {
      G.version = v;
      G.bloqueado = false;
      G.sucio = true;
      return C.guardarYa();
    });
  };
  C.aceptarRemoto = function (version) {
    clearTimeout(G.espera);
    G.version = version;
    G.sucio = false;
    G.etiquetas = [];
    G.bloqueado = false;
    estado('ok');
  };

  // Al volver la conexión, guarda enseguida en vez de esperar el reintento
  window.addEventListener('online', function () {
    if (G.sucio && !G.bloqueado && !G.guardando) { clearTimeout(G.reintento); C.guardarYa(); }
  });
})(window.RCRM = window.RCRM || {});
