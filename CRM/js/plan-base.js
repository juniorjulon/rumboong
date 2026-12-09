/* =====================================================================
   RUMBO CRM · Planificación: utilidades base
   Fechas, feriados del Perú, colores, reglas para mover actividades,
   limpieza de datos y ayudas de interfaz (avisos y ventanas).
   No guarda nada: eso vive en plan-guardado.js.
   ===================================================================== */
(function (C) {
  'use strict';

  // ── Calendario ───────────────────────────────────────────────────────
  C.MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  C.MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  C.DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  C.DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

  // Feriados nacionales del Perú 2027 (D. Leg. 713 y leyes 31381, 31788 y 31822).
  // Los días no laborables se decretan cada año y no están aquí.
  C.FERIADOS = {
    '2027-01-01': 'Año Nuevo',
    '2027-03-25': 'Jueves Santo',
    '2027-03-26': 'Viernes Santo',
    '2027-05-01': 'Día del Trabajo',
    '2027-06-07': 'Batalla de Arica y Día de la Bandera',
    '2027-06-29': 'San Pedro y San Pablo',
    '2027-07-23': 'Día de la Fuerza Aérea del Perú',
    '2027-07-28': 'Fiestas Patrias',
    '2027-07-29': 'Fiestas Patrias',
    '2027-08-06': 'Batalla de Junín',
    '2027-08-30': 'Santa Rosa de Lima',
    '2027-10-08': 'Combate de Angamos',
    '2027-11-01': 'Día de Todos los Santos',
    '2027-12-08': 'Inmaculada Concepción',
    '2027-12-09': 'Batalla de Ayacucho',
    '2027-12-25': 'Navidad'
  };

  // Colores para líneas y estados (las clases .c-* están en planificacion.css)
  C.PALETA = {
    azul: 'Azul', celeste: 'Celeste', verde: 'Verde', teal: 'Verde petróleo', ambar: 'Ámbar',
    naranja: 'Naranja', morado: 'Morado', rosa: 'Rosa', rojo: 'Rojo', gris: 'Gris'
  };
  // Íconos para modalidades (Tabler Icons)
  C.ICONOS = {
    'users': 'Personas', 'device-laptop': 'Computadora', 'arrows-shuffle': 'Mixto', 'video': 'Cámara',
    'map-pin': 'Lugar', 'phone': 'Teléfono', 'point': 'Punto'
  };

  C.LISTAS_BASE = {
    lineas: [{ nombre: 'General', color: 'azul', metas: true }],
    modalidades: [{ nombre: 'Presencial', icono: 'users' }, { nombre: 'Virtual', icono: 'device-laptop' }, { nombre: 'No aplica', icono: 'point' }],
    tipos: [],
    estados: [{ nombre: 'Tentativa', color: 'gris' }, { nombre: 'Confirmada', color: 'verde' }, { nombre: 'Realizada', color: 'azul' }, { nombre: 'Cancelada', color: 'rojo' }],
    costos: ['Gratis', 'Pagada', 'No aplica'],
    areas: ['Coordinación General', 'Gestión de Aprendizaje', 'Operaciones y Proyectos', 'Comunicaciones y Marketing', 'Finanzas']
  };

  // ── Ayudas generales ─────────────────────────────────────────────────
  C.$ = function (s, r) { return (r || document).querySelector(s); };
  C.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  C.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  C.clonar = function (o) { return JSON.parse(JSON.stringify(o)); };
  C.uid = function () { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  C.mayus = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };
  C.normal = function (s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); };

  // ── Fechas (siempre en UTC para que la zona horaria no mueva el día) ─
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  C.diasDelMes = function (a, m) { return new Date(Date.UTC(a, m, 0)).getUTCDate(); };
  C.iso = function (a, m, d) { return a + '-' + dos(m) + '-' + dos(d); };
  C.leerIso = function (s) {
    var r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!r) return null;
    var a = +r[1], m = +r[2], d = +r[3];
    if (m < 1 || m > 12 || d < 1 || d > C.diasDelMes(a, m)) return null;
    return { a: a, m: m, d: d };
  };
  C.diaSemana = function (s) {
    var f = C.leerIso(s);
    return f ? new Date(Date.UTC(f.a, f.m - 1, f.d)).getUTCDay() : -1;
  };
  C.sumarDias = function (s, n) {
    var f = C.leerIso(s), t = new Date(Date.UTC(f.a, f.m - 1, f.d + n));
    return C.iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  };
  C.qDeMes = function (m) { return Math.ceil(m / 3); };
  C.textoDia = function (s) {
    var f = C.leerIso(s);
    return C.DIAS[C.diaSemana(s)] + ' ' + f.d + ' de ' + C.MESES[f.m - 1].toLowerCase();
  };

  // ¿Cae en feriado o en un fin de semana largo?
  C.avisoDia = function (s) {
    if (!C.leerIso(s)) return null;
    if (C.FERIADOS[s]) return { tipo: 'feriado', texto: 'Es feriado: ' + C.FERIADOS[s] + '.' };
    var ds = C.diaSemana(s);
    if (ds === 6 || ds === 0) {
      var vie = C.sumarDias(s, ds === 6 ? -1 : -2), lun = C.sumarDias(s, ds === 6 ? 2 : 1);
      if (C.FERIADOS[vie]) return { tipo: 'largo', texto: 'Fin de semana largo por ' + C.FERIADOS[vie] + ' (viernes ' + C.leerIso(vie).d + ').' };
      if (C.FERIADOS[lun]) return { tipo: 'largo', texto: 'Fin de semana largo por ' + C.FERIADOS[lun] + ' (lunes ' + C.leerIso(lun).d + ').' };
    }
    return null;
  };
  C.feriadosDelMes = function (a, m) {
    var pre = a + '-' + dos(m) + '-';
    return Object.keys(C.FERIADOS).filter(function (k) { return k.indexOf(pre) === 0; }).sort().map(function (k) {
      return { fecha: k, d: +k.slice(8), nombre: C.FERIADOS[k] };
    });
  };

  // ── "Cuándo" de una actividad ────────────────────────────────────────
  // { tipo: 'dia', fecha: 'AAAA-MM-DD' } | { tipo: 'mes', mes } | { tipo: 'q', q } | { tipo: 'rango', desde, hasta }
  function entero(n, min, max) { n = +n; return n % 1 === 0 && n >= min && n <= max ? n : null; }
  C.cuandoValido = function (c, anio) {
    if (!c || typeof c !== 'object') return null;
    if (c.tipo === 'dia') {
      var f = C.leerIso(c.fecha);
      if (!f) return null;
      if (anio && f.a !== anio) return { tipo: 'dia', fecha: C.iso(anio, f.m, Math.min(f.d, C.diasDelMes(anio, f.m))) };
      return { tipo: 'dia', fecha: c.fecha };
    }
    if (c.tipo === 'mes') { var m = entero(c.mes, 1, 12); return m ? { tipo: 'mes', mes: m } : null; }
    if (c.tipo === 'q') { var q = entero(c.q, 1, 4); return q ? { tipo: 'q', q: q } : null; }
    if (c.tipo === 'rango') {
      var a = entero(c.desde, 1, 12), b = entero(c.hasta, 1, 12);
      if (!a || !b) return null;
      if (b < a) { var t = a; a = b; b = t; }
      return a === b ? { tipo: 'mes', mes: a } : { tipo: 'rango', desde: a, hasta: b };
    }
    return null;
  };
  // Meses que toca: [desde, hasta]
  C.mesesDe = function (c) {
    if (c.tipo === 'dia') { var m = C.leerIso(c.fecha).m; return [m, m]; }
    if (c.tipo === 'mes') return [c.mes, c.mes];
    if (c.tipo === 'q') return [c.q * 3 - 2, c.q * 3];
    return [c.desde, c.hasta];
  };
  C.mesDe = function (c) { return c.tipo === 'dia' ? C.leerIso(c.fecha).m : c.tipo === 'mes' ? c.mes : 0; };
  C.qDe = function (c) {
    if (c.tipo === 'q') return c.q;
    var r = C.mesesDe(c), a = C.qDeMes(r[0]);
    return a === C.qDeMes(r[1]) ? a : 0;
  };
  // Orden cronológico: franjas al inicio de su mes, luego días, luego "día por definir" y al final del Q lo que no tiene mes
  C.claveOrden = function (c) {
    if (c.tipo === 'rango') return c.desde * 100;
    if (c.tipo === 'dia') { var f = C.leerIso(c.fecha); return f.m * 100 + f.d + 1; }
    if (c.tipo === 'mes') return c.mes * 100 + 50;
    return c.q * 300 + 90;
  };
  C.ordenar = function (lista) {
    return lista.slice().sort(function (a, b) {
      return C.claveOrden(a.cuando) - C.claveOrden(b.cuando) || a.orden - b.orden || String(a.titulo).localeCompare(String(b.titulo), 'es');
    });
  };

  C.textoCuando = function (c) {
    if (c.tipo === 'dia') return C.mayus(C.textoDia(c.fecha));
    if (c.tipo === 'mes') return C.MESES[c.mes - 1] + ', día por definir';
    if (c.tipo === 'q') return 'Q' + c.q + ', fecha por definir';
    if (c.desde === 1 && c.hasta === 12) return 'Todo el año';
    return C.MESES[c.desde - 1] + ' a ' + C.MESES[c.hasta - 1].toLowerCase();
  };
  C.textoCorto = function (c) {
    if (c.tipo === 'dia') return C.mayus(C.DIAS_CORTOS[C.diaSemana(c.fecha)]) + ' ' + C.leerIso(c.fecha).d;
    if (c.tipo === 'mes') return 'Día por definir';
    if (c.tipo === 'q') return 'Fecha por definir';
    if (c.desde === 1 && c.hasta === 12) return 'Todo el año';
    return C.mayus(C.MESES_CORTOS[c.desde - 1]) + ' a ' + C.MESES_CORTOS[c.hasta - 1];
  };
  // Columnas de la tabla
  C.textoQ = function (c) {
    if (c.tipo === 'rango' && c.desde === 1 && c.hasta === 12) return 'Todo el año';
    var r = C.mesesDe(c), a = C.qDeMes(r[0]), b = C.qDeMes(r[1]);
    return a === b ? 'Q' + a : 'Q' + a + ' a Q' + b;
  };
  C.textoMes = function (c) {
    if (c.tipo === 'q') return 'Por definir';
    if (c.tipo === 'rango') return C.textoCorto(c);
    return C.MESES[C.mesDe(c) - 1];
  };
  C.fechaTabla = function (c) {
    if (c.tipo === 'dia') { var f = C.leerIso(c.fecha); return dos(f.d) + '/' + dos(f.m) + '/' + f.a; }
    if (c.tipo === 'rango') return C.textoCuando(c);
    return 'Por definir';
  };
  C.textoDiaSemana = function (c) { return c.tipo === 'dia' ? C.mayus(C.DIAS[C.diaSemana(c.fecha)]) : ''; };
  // A dónde quedó, con su preposición, para usar dentro de una frase: "pasó al viernes 23 de abril"
  C.textoDestino = function (c) {
    if (c.tipo === 'dia') return 'al ' + C.textoDia(c.fecha);
    if (c.tipo === 'mes') return 'a ' + C.MESES[c.mes - 1].toLowerCase() + ' (día por definir)';
    if (c.tipo === 'q') return 'al Q' + c.q + ' (sin mes)';
    if (c.desde === 1 && c.hasta === 12) return 'a todo el año';
    return 'a la franja de ' + C.textoCuando(c).toLowerCase();
  };

  // ── Reglas para mover ────────────────────────────────────────────────
  // Al pasar a otro mes se mantiene el número de día. Si el mes no lo tiene, queda el último día.
  C.moverAMes = function (c, m, anio) {
    var r = { cuando: null, aviso: '' };
    if (c.tipo === 'dia') {
      var f = C.leerIso(c.fecha), d = Math.min(f.d, C.diasDelMes(anio, m));
      r.cuando = { tipo: 'dia', fecha: C.iso(anio, m, d) };
      // El aviso no repite la fecha: el mensaje de quien lo muestra ya dice a dónde pasó
      var av = C.avisoDia(r.cuando.fecha);
      if (d < f.d) r.aviso = C.MESES[m - 1] + ' no tiene día ' + f.d + ', así que quedó el ' + d + '.';
      else if (av) r.aviso = av.texto;
      else if (C.diaSemana(r.cuando.fecha) === 0) r.aviso = 'Cae domingo. Revisa el día.';
    } else if (c.tipo === 'rango') {
      var largo = c.hasta - c.desde, desde = Math.max(1, Math.min(m, 12 - largo));
      r.cuando = { tipo: 'rango', desde: desde, hasta: desde + largo };
      if (desde !== m) r.aviso = 'La franja no entraba completa. Ahora va de ' + C.textoCuando(r.cuando).toLowerCase() + '.';
    } else {
      r.cuando = { tipo: 'mes', mes: m };
    }
    return r;
  };
  C.aSoloQ = function (q) { return { tipo: 'q', q: q }; };
  // Cambia de Q conservando la posición dentro del trimestre (2.º mes del Q1 pasa al 2.º mes del Q3)
  C.desplazarQ = function (c, q, anio) {
    if (c.tipo === 'q') return { cuando: C.aSoloQ(q), aviso: '' };
    var primero = C.mesesDe(c)[0];
    return C.moverAMes(c, primero + (q - C.qDeMes(primero)) * 3, anio);
  };

  // ── Limpieza de los datos (al cargar, importar o restaurar) ──────────
  function txt(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 300); }
  function nota(v) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, 3000); }
  function nombres(lista, crear) {
    var vistos = {}, out = [];
    (Array.isArray(lista) ? lista : []).forEach(function (x) {
      var o = crear(typeof x === 'string' ? { nombre: x } : (x || {}));
      if (o && o.nombre && !vistos[o.nombre]) { vistos[o.nombre] = 1; out.push(o); }
    });
    return out;
  }
  function textos(lista) {
    return nombres(lista, function (x) { return { nombre: txt(x.nombre, 120) }; }).map(function (x) { return x.nombre; });
  }
  C.normalizarDatos = function (d) {
    d = d && typeof d === 'object' ? d : {};
    var anio = entero(d.anio, 2000, 2100) || 2027, L = d.listas || {}, B = C.LISTAS_BASE;
    var listas = {
      lineas: nombres(L.lineas, function (x) { return { nombre: txt(x.nombre, 120), color: C.PALETA[x.color] ? x.color : 'gris', metas: !!x.metas }; }),
      modalidades: nombres(L.modalidades, function (x) { return { nombre: txt(x.nombre, 120), icono: C.ICONOS[x.icono] ? x.icono : 'point' }; }),
      tipos: textos(L.tipos),
      estados: nombres(L.estados, function (x) { return { nombre: txt(x.nombre, 120), color: C.PALETA[x.color] ? x.color : 'gris' }; }),
      costos: textos(L.costos),
      areas: textos(L.areas)
    };
    ['lineas', 'modalidades', 'estados', 'costos', 'areas'].forEach(function (k) { if (!listas[k].length) listas[k] = C.clonar(B[k]); });

    var M = d.metas || {};
    function cuatro(v) { return [0, 1, 2, 3].map(function (i) { return entero(v && v[i], 0, 99) === null ? 2 : +v[i]; }); }
    var metas = {
      presenciales: cuatro(M.presenciales),
      virtuales: cuatro(M.virtuales),
      financiamiento: (Array.isArray(M.financiamiento) ? M.financiamiento : []).map(function (x) {
        return { tipo: txt(x && x.tipo, 120), meta: entero(x && x.meta, 0, 999) || 0 };
      }).filter(function (x) { return x.tipo; })
    };

    var ids = {};
    var acts = (Array.isArray(d.actividades) ? d.actividades : []).filter(function (a) { return a && typeof a === 'object'; }).map(function (a, i) {
      var id = txt(a.id, 40);
      if (!/^[A-Za-z0-9_-]+$/.test(id) || ids[id]) id = C.uid();
      ids[id] = 1;
      return {
        id: id,
        titulo: txt(a.titulo, 200) || 'Actividad sin nombre',
        linea: txt(a.linea, 120) || listas.lineas[0].nombre,
        tipo: txt(a.tipo, 120),
        modalidad: txt(a.modalidad, 120) || listas.modalidades[0].nombre,
        cuando: C.cuandoValido(a.cuando, anio) || { tipo: 'q', q: 1 },
        publico: txt(a.publico, 200),
        lugar: txt(a.lugar, 200),
        costo: txt(a.costo, 120),
        estado: txt(a.estado, 120) || listas.estados[0].nombre,
        area: txt(a.area, 120),
        persona: txt(a.persona, 120),
        notas: nota(a.notas),
        orden: isFinite(+a.orden) ? +a.orden : i
      };
    });

    // Lo que usan las actividades debe existir en las listas
    function falta(lista, nombre, nuevo) {
      if (!nombre) return;
      for (var i = 0; i < lista.length; i++) if ((lista[i].nombre || lista[i]) === nombre) return;
      lista.push(nuevo);
    }
    acts.forEach(function (a) {
      falta(listas.lineas, a.linea, { nombre: a.linea, color: 'gris', metas: false });
      falta(listas.modalidades, a.modalidad, { nombre: a.modalidad, icono: 'point' });
      falta(listas.estados, a.estado, { nombre: a.estado, color: 'gris' });
      falta(listas.tipos, a.tipo, a.tipo);
      falta(listas.costos, a.costo, a.costo);
      falta(listas.areas, a.area, a.area);
    });

    return {
      formato: 1, anio: anio, listas: listas, metas: metas, actividades: acts,
      actualizado: txt(d.actualizado, 40), actualizado_por: txt(d.actualizado_por, 80)
    };
  };

  // ── Consultas a las listas (sobre los datos cargados) ────────────────
  function buscarNombre(lista, nombre) {
    for (var i = 0; i < lista.length; i++) if (lista[i].nombre === nombre) return lista[i];
    return null;
  }
  C.lineaDe = function (n) { return buscarNombre(C.S.datos.listas.lineas, n); };
  C.colorLinea = function (n) { var l = C.lineaDe(n); return l ? l.color : 'gris'; };
  C.iconoModalidad = function (n) { var l = buscarNombre(C.S.datos.listas.modalidades, n); return l ? l.icono : 'point'; };
  C.colorEstado = function (n) { var l = buscarNombre(C.S.datos.listas.estados, n); return l ? l.color : 'gris'; };
  C.esCancelada = function (a) { return C.normal(a.estado).indexOf('cancelad') === 0; };

  // ── Avisos flotantes (con acción opcional, por ejemplo "Deshacer") ───
  C.toast = function (texto, tipo, accion) {
    var caja = document.getElementById('rumbo-toasts');
    if (!caja) {
      caja = document.createElement('div');
      caja.id = 'rumbo-toasts';
      caja.setAttribute('role', 'status');
      caja.setAttribute('aria-live', 'polite');
      document.body.appendChild(caja);
    }
    var t = document.createElement('div');
    t.className = 'rumbo-toast' + (tipo ? ' ' + tipo : '');
    t.innerHTML = '<span>' + C.esc(texto) + '</span>' + (accion ? '<button type="button" class="toast-accion">' + C.esc(accion.texto) + '</button>' : '');
    caja.appendChild(t);
    while (caja.children.length > 2) caja.removeChild(caja.firstChild);
    function fuera() { t.classList.add('fuera'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 400); }
    var espera = setTimeout(fuera, Math.max(3500, Math.min(9000, String(texto).length * 70)) + (accion ? 3000 : 0));
    t.addEventListener('click', function (e) {
      if (accion && e.target.closest('.toast-accion')) accion.fn();
      clearTimeout(espera);
      fuera();
    });
  };

  // ── Ventanas (mismo diseño que el panel) ─────────────────────────────
  // C.modal({ titulo, html, pie, chico, ancho, alAbrir, antesDeCerrar }) → { el, cerrar, $ }
  C.modal = function (o) {
    var previo = document.activeElement;
    var fondo = document.createElement('div');
    fondo.className = 'modal-fondo';
    fondo.innerHTML = '<div class="modal' + (o.chico ? ' chico' : '') + (o.ancho ? ' ancho' : '') + '" role="dialog" aria-modal="true" aria-label="' + C.esc(o.titulo) + '">' +
      '<div class="modal-head"><h2>' + C.esc(o.titulo) + '</h2><button class="modal-cerrar" type="button" aria-label="Cerrar">×</button></div>' +
      '<div class="modal-body">' + (o.html || '') + '</div>' + (o.pie ? '<div class="modal-pie">' + o.pie + '</div>' : '') + '</div>';
    document.body.appendChild(fondo);
    document.body.style.overflow = 'hidden';
    function cerrar(forzar) {
      if (forzar !== true && o.antesDeCerrar && o.antesDeCerrar() === false) return;
      if (fondo.parentNode) fondo.parentNode.removeChild(fondo);
      if (!C.$('.modal-fondo')) document.body.style.overflow = '';
      document.removeEventListener('keydown', tecla);
      if (previo && previo.focus && document.body.contains(previo)) previo.focus();
    }
    function tecla(e) { if (e.key === 'Escape' && C.$$('.modal-fondo').pop() === fondo) { e.stopPropagation(); cerrar(); } }
    document.addEventListener('keydown', tecla);
    C.$('.modal-cerrar', fondo).addEventListener('click', function () { cerrar(); });
    fondo.addEventListener('mousedown', function (e) { if (e.target === fondo) cerrar(); });
    var m = { el: fondo, cerrar: cerrar, $: function (s) { return C.$(s, fondo); }, $$: function (s) { return C.$$(s, fondo); } };
    if (o.alAbrir) o.alAbrir(m);
    var foco = C.$('[autofocus]', fondo) || C.$('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button', fondo) || C.$('.modal-cerrar', fondo);
    if (foco) setTimeout(function () { foco.focus(); }, 30);
    return m;
  };

  // Pregunta sí o no con una ventana propia. Devuelve una promesa con true o false.
  C.confirmar = function (o) {
    return new Promise(function (resolver) {
      var listo = false;
      var m = C.modal({
        titulo: o.titulo, chico: true,
        html: '<p class="p-sub" style="margin:0">' + C.esc(o.texto) + '</p>',
        pie: '<button class="btn btn-line" type="button" data-no>' + C.esc(o.no || 'Cancelar') + '</button>' +
          '<button class="btn ' + (o.peligro ? 'btn-rojo' : 'btn-primary') + '" type="button" data-si>' + C.esc(o.si || 'Aceptar') + '</button>',
        antesDeCerrar: function () { if (!listo) { listo = true; resolver(false); } return true; }
      });
      m.$('[data-no]').addEventListener('click', function () { m.cerrar(); });
      m.$('[data-si]').addEventListener('click', function () { listo = true; resolver(true); m.cerrar(true); });
    });
  };

  // Botón en espera: pone un círculo que gira y lo desactiva
  C.cargando = function (btn, si, texto) {
    if (!btn) return;
    if (si) {
      btn.dataset.html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spin" aria-hidden="true"></span> ' + C.esc(texto || 'Un momento…');
    } else {
      btn.disabled = false;
      if (btn.dataset.html) btn.innerHTML = btn.dataset.html;
    }
  };
})(window.RCRM = window.RCRM || {});
