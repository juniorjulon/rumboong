/* =====================================================================
   RUMBO CRM · Planificación: vistas
   Tablero por Q, línea de tiempo de 12 meses, tabla editable, resumen de
   metas y leyenda (que también filtra). Todas leen C.S.datos y avisan los
   cambios a C.app, que guarda y vuelve a pintar.
   ===================================================================== */
(function (C) {
  'use strict';

  var V = C.vistas = {};
  var esc = C.esc;

  // ── Qué se ve según los filtros ──────────────────────────────────────
  V.visibles = function () {
    var S = C.S, f = S.filtros, texto = C.normal(f.texto);
    return S.datos.actividades.filter(function (a) {
      if (f.lineas[a.linea] || f.modalidades[a.modalidad]) return false;
      if (f.estado && a.estado !== f.estado) return false;
      if (texto) {
        var todo = C.normal([a.titulo, a.tipo, a.linea, a.modalidad, a.lugar, a.publico, a.area, a.persona, a.notas, a.estado].join(' '));
        if (todo.indexOf(texto) < 0) return false;
      }
      return true;
    });
  };
  V.hayFiltros = function () {
    var f = C.S.filtros;
    return !!(f.texto || f.estado || Object.keys(f.lineas).length || Object.keys(f.modalidades).length);
  };

  // Zona a la que pertenece una actividad (mes o "sin mes" de un Q)
  V.zonaDe = function (a) {
    var c = a.cuando;
    if (c.tipo === 'q') return { tipo: 'q', valor: c.q };
    return { tipo: 'mes', valor: c.tipo === 'rango' ? c.desde : C.mesDe(c) };
  };
  function mismaZona(a, z) { var y = V.zonaDe(a); return y.tipo === z.tipo && y.valor === z.valor && a.cuando.tipo !== 'rango'; }
  V.idsDeZona = function (z) {
    return C.ordenar(V.visibles()).filter(function (a) { return mismaZona(a, z); }).map(function (a) { return a.id; });
  };

  // ── Tarjeta de una actividad ─────────────────────────────────────────
  function chipEstado(a) {
    if (!a.estado || C.normal(a.estado) === 'tentativa') return '';
    return '<span class="chip pal c-' + C.colorEstado(a.estado) + ' tj-est">' + esc(a.estado) + '</span>';
  }
  function etiquetaAccesible(a, av) {
    return [a.titulo, a.linea, a.modalidad, C.textoCuando(a.cuando), a.estado, av ? av.texto : ''].filter(Boolean).join('. ');
  }
  function tarjeta(a, extra) {
    var ed = C.app.puedeEditar(), av = a.cuando.tipo === 'dia' ? C.avisoDia(a.cuando.fecha) : null;
    var clases = 'tj c-' + C.colorLinea(a.linea) + (C.esCancelada(a) ? ' cancelada' : '') +
      (a.cuando.tipo === 'rango' ? ' franja' : '') + (a.cuando.tipo === 'q' || a.cuando.tipo === 'mes' ? ' por-definir' : '') + (extra ? ' ' + extra : '');
    return '<article class="' + clases + '" data-id="' + esc(a.id) + '"' + (ed && C.S.punteroFino ? ' draggable="true"' : '') + '>' +
      '<button class="tj-abrir" type="button" data-abrir="' + esc(a.id) + '" aria-label="' + esc(etiquetaAccesible(a, av)) + '">' +
        '<span class="tj-top"><i class="ti ti-' + C.iconoModalidad(a.modalidad) + ' tj-mod" aria-hidden="true" title="' + esc(a.modalidad) + '"></i>' +
        '<span class="tj-fecha">' + esc(C.textoCorto(a.cuando)) + '</span>' +
        (av ? '<i class="ti ti-alert-triangle tj-aviso" aria-hidden="true" title="' + esc(av.texto) + '"></i>' : '') + chipEstado(a) + '</span>' +
        '<span class="tj-tit">' + esc(a.titulo) + '</span>' +
        (a.lugar ? '<span class="tj-lugar">' + esc(a.lugar) + '</span>' : '') +
      '</button>' +
      (ed ? '<button class="tj-mover" type="button" data-mover="' + esc(a.id) + '" aria-label="Mover ' + esc(a.titulo) + '" title="Mover a…"><i class="ti ti-arrows-move" aria-hidden="true"></i></button>' : '') +
    '</article>';
  }
  function tarjetaMini(a, corta) {
    var av = a.cuando.tipo === 'dia' ? C.avisoDia(a.cuando.fecha) : null;
    var dia = a.cuando.tipo === 'dia' ? C.leerIso(a.cuando.fecha).d : '';
    var clases = 'tj mini c-' + C.colorLinea(a.linea) + (C.esCancelada(a) ? ' cancelada' : '') +
      (a.cuando.tipo === 'rango' ? ' franja' : '') + (a.cuando.tipo === 'q' || a.cuando.tipo === 'mes' ? ' por-definir' : '') +
      (corta.ini ? ' corta-ini' : '') + (corta.fin ? ' corta-fin' : '');
    return '<article class="' + clases + '" data-id="' + esc(a.id) + '"' + (C.app.puedeEditar() && C.S.punteroFino ? ' draggable="true"' : '') + '>' +
      '<button class="tj-abrir" type="button" data-abrir="' + esc(a.id) + '" aria-label="' + esc(etiquetaAccesible(a, av)) + '" title="' + esc(a.titulo + '\n' + C.textoCuando(a.cuando) + (av ? '\n' + av.texto : '')) + '">' +
        '<i class="ti ti-' + C.iconoModalidad(a.modalidad) + ' tj-mod" aria-hidden="true"></i>' +
        (dia ? '<span class="tj-dia">' + dia + '</span>' : '') +
        (av ? '<i class="ti ti-alert-triangle tj-aviso" aria-hidden="true"></i>' : '') +
        '<span class="tj-tit">' + esc(a.titulo) + '</span>' +
      '</button></article>';
  }

  function textoFeriados(lista) {
    return lista.map(function (f) { return f.d + ': ' + f.nombre; }).join('\n');
  }

  // ── Tablero por Q ────────────────────────────────────────────────────
  V.tablero = function (cont) {
    var S = C.S, lista = C.ordenar(V.visibles()), ed = C.app.puedeEditar(), anio = S.datos.anio;
    var html = '<div class="tablero">';
    for (var q = 1; q <= 4; q++) {
      var franjas = lista.filter(function (a) { var r = C.mesesDe(a.cuando); return a.cuando.tipo === 'rango' && r[0] <= q * 3 && r[1] >= q * 3 - 2; });
      var total = franjas.length + lista.filter(function (a) { return a.cuando.tipo !== 'rango' && C.qDe(a.cuando) === q; }).length;
      html += '<section class="tq' + (S.qMovil === q ? ' activo' : '') + '" data-q="' + q + '" aria-label="Q' + q + '">' +
        '<header class="tq-cab"><h3>Q' + q + '</h3><span class="tq-meses">' + C.MESES[q * 3 - 3] + ' a ' + C.MESES[q * 3 - 1].toLowerCase() + '</span>' +
        '<span class="tq-n">' + total + (total === 1 ? ' actividad' : ' actividades') + '</span></header>';
      if (franjas.length) {
        html += '<div class="tq-franjas"><div class="tm-cab"><span class="tm-nom">Varios meses</span><span class="tm-n">' + franjas.length + '</span></div>' +
          '<div class="lista-franjas">' + franjas.map(function (a) { return tarjeta(a); }).join('') + '</div></div>';
      }
      for (var m = q * 3 - 2; m <= q * 3; m++) {
        var delMes = lista.filter(function (a) { return a.cuando.tipo !== 'rango' && C.mesDe(a.cuando) === m; });
        var fer = C.feriadosDelMes(anio, m);
        html += '<div class="tm">' +
          '<div class="tm-cab"><span class="tm-nom">' + C.MESES[m - 1] + '</span>' +
            (fer.length ? '<span class="tm-fer" title="' + esc('Feriados:\n' + textoFeriados(fer)) + '"><i class="ti ti-flag" aria-hidden="true"></i>' + fer.length + '<span class="sr">' + (fer.length === 1 ? ' feriado' : ' feriados') + '</span></span>' : '') +
            '<span class="tm-n">' + delMes.length + '</span>' +
            (ed ? '<button class="tm-mas" type="button" data-nueva-mes="' + m + '" aria-label="Agregar actividad en ' + C.MESES[m - 1].toLowerCase() + '" title="Agregar en ' + C.MESES[m - 1].toLowerCase() + '"><i class="ti ti-plus" aria-hidden="true"></i></button>' : '') +
          '</div>' +
          '<div class="zona" data-zona="mes" data-valor="' + m + '">' + delMes.map(function (a) { return tarjeta(a); }).join('') + '</div></div>';
      }
      var sinMes = lista.filter(function (a) { return a.cuando.tipo === 'q' && a.cuando.q === q; });
      html += '<div class="tm tm-sin"><div class="tm-cab"><span class="tm-nom">Sin mes en Q' + q + '</span><span class="tm-n">' + sinMes.length + '</span>' +
        (ed ? '<button class="tm-mas" type="button" data-nueva-q="' + q + '" aria-label="Agregar actividad sin mes en Q' + q + '" title="Agregar sin mes"><i class="ti ti-plus" aria-hidden="true"></i></button>' : '') + '</div>' +
        '<div class="zona" data-zona="q" data-valor="' + q + '">' + sinMes.map(function (a) { return tarjeta(a); }).join('') + '</div></div>';
      html += '</section>';
    }
    cont.innerHTML = html + '</div>';
    if (ed && S.punteroFino) arrastreTablero(cont);
  };

  // Arrastrar y soltar en el tablero
  var arr = { id: null, desfase: 0 };
  function limpiarArrastre() {
    arr.id = null;
    arr.desfase = 0;
    document.body.classList.remove('con-arrastre');
    C.$$('.arrastrando').forEach(function (x) { x.classList.remove('arrastrando'); });
    C.$$('.hueco, .lt-sombra').forEach(function (x) { x.parentNode.removeChild(x); });
    C.$$('.zona-sobre').forEach(function (x) { x.classList.remove('zona-sobre'); });
    C.$$('.soltar-antes, .soltar-despues').forEach(function (x) { x.classList.remove('soltar-antes', 'soltar-despues'); });
  }
  V.limpiarArrastre = limpiarArrastre;
  function empezar(e, el) {
    arr.id = el.getAttribute('data-id');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', arr.id); } catch (x) { /* nada */ }
    setTimeout(function () { el.classList.add('arrastrando'); document.body.classList.add('con-arrastre'); }, 0);
  }
  function indiceEn(zona, y) {
    var tarjetas = C.$$('.tj:not(.arrastrando)', zona);
    for (var i = 0; i < tarjetas.length; i++) {
      var r = tarjetas[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return tarjetas.length;
  }
  function marcarHueco(zona, i) {
    var hueco = C.$('.hueco');
    if (!hueco) { hueco = document.createElement('div'); hueco.className = 'hueco'; }
    var tarjetas = C.$$('.tj:not(.arrastrando)', zona);
    if (tarjetas[i]) zona.insertBefore(hueco, tarjetas[i]); else zona.appendChild(hueco);
    C.$$('.zona-sobre').forEach(function (x) { if (x !== zona) x.classList.remove('zona-sobre'); });
    zona.classList.add('zona-sobre');
  }
  function arrastreTablero(raiz) {
    raiz.addEventListener('dragstart', function (e) {
      var el = e.target.closest && e.target.closest('.tj[draggable="true"]');
      if (el) empezar(e, el);
    });
    raiz.addEventListener('dragend', limpiarArrastre);
    raiz.addEventListener('dragover', function (e) {
      var z = e.target.closest && e.target.closest('.zona');
      if (!z || !arr.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      marcarHueco(z, indiceEn(z, e.clientY));
    });
    raiz.addEventListener('drop', function (e) {
      var z = e.target.closest && e.target.closest('.zona');
      if (!z || !arr.id) return;
      e.preventDefault();
      var id = arr.id, idx = indiceEn(z, e.clientY);
      var zona = { tipo: z.getAttribute('data-zona'), valor: +z.getAttribute('data-valor') };
      var ids = C.$$('.tj:not(.arrastrando)', z).map(function (x) { return x.getAttribute('data-id'); });
      limpiarArrastre();
      C.app.soltar(id, zona, idx, ids);
    });
  }

  // ── Línea de tiempo ──────────────────────────────────────────────────
  function empacar(items, ini, fin) {
    var filas = [], out = [];
    items.forEach(function (a) {
      var r = C.mesesDe(a.cuando), s = Math.max(r[0], ini) - ini, e = Math.min(r[1], fin) - ini;
      for (var f = 0; ; f++) {
        if (!filas[f]) filas[f] = [];
        var libre = true, k;
        for (k = s; k <= e; k++) if (filas[f][k]) { libre = false; break; }
        if (libre) {
          for (k = s; k <= e; k++) filas[f][k] = 1;
          out.push({ a: a, c1: s + 1, c2: e + 2, f: f + 1, corta: { ini: r[0] < ini, fin: r[1] > fin } });
          break;
        }
      }
    });
    return { items: out, filas: Math.max(1, filas.length) };
  }
  V.linea = function (cont) {
    var S = C.S, anio = S.datos.anio, lista = C.ordenar(V.visibles());
    var q = S.lineaQ, ini = q ? q * 3 - 2 : 1, fin = q ? q * 3 : 12, n = fin - ini + 1;
    var lineas = S.datos.listas.lineas.filter(function (l) { return !S.filtros.lineas[l.nombre]; });
    var html = '<div class="lt" style="--n:' + n + '">';
    html += '<div class="lt-cab"><div class="lt-esq">Línea del planning</div><div class="lt-meses">';
    for (var t = C.qDeMes(ini); t <= C.qDeMes(fin); t++) {
      html += '<div class="lt-q" style="grid-column:' + (t * 3 - 2 - ini + 1) + ' / ' + (t * 3 - ini + 2) + '">Q' + t + '</div>';
    }
    for (var m = ini; m <= fin; m++) {
      var fer = C.feriadosDelMes(anio, m);
      html += '<div class="lt-mes" style="grid-column:' + (m - ini + 1) + '">' + C.mayus(n <= 3 ? C.MESES[m - 1] : C.MESES_CORTOS[m - 1]) +
        (fer.length ? ' <span class="tm-fer" title="' + esc('Feriados:\n' + textoFeriados(fer)) + '"><i class="ti ti-flag" aria-hidden="true"></i>' + fer.length + '</span>' : '') + '</div>';
    }
    html += '</div></div>';
    if (!lineas.length) html += '<div class="vacio-msg">Todas las líneas están ocultas. Actívalas en la leyenda.</div>';
    lineas.forEach(function (l) {
      var items = lista.filter(function (a) { var r = C.mesesDe(a.cuando); return a.linea === l.nombre && r[0] <= fin && r[1] >= ini; });
      var p = empacar(items, ini, fin);
      html += '<div class="lt-fila">' +
        '<div class="lt-nombre c-' + l.color + '"><span class="lt-punto" aria-hidden="true"></span><span class="lt-nom-t">' + esc(l.nombre) + '</span><small>' + items.length + '</small></div>' +
        '<div class="lt-pista" data-linea="' + esc(l.nombre) + '" style="grid-template-rows:repeat(' + p.filas + ', auto)">';
      for (var k = 1; k <= n; k++) html += '<div class="lt-celda' + ((ini + k - 2) % 3 === 2 ? ' fin-q' : '') + '" style="grid-column:' + k + ';grid-row:1 / ' + (p.filas + 1) + '" aria-hidden="true"></div>';
      p.items.forEach(function (x) {
        html += '<div class="lt-it" style="grid-column:' + x.c1 + ' / ' + x.c2 + ';grid-row:' + x.f + '">' + tarjetaMini(x.a, x.corta) + '</div>';
      });
      html += '</div></div>';
    });
    cont.innerHTML = html + '</div>';
    if (C.app.puedeEditar() && S.punteroFino) arrastreLinea(cont, ini, n);
  };

  function mesBajo(pista, x, ini, n) {
    var r = pista.getBoundingClientRect();
    var col = Math.floor((x - r.left) / (r.width / n));
    return ini + Math.max(0, Math.min(n - 1, col));
  }
  function arrastreLinea(raiz, ini, n) {
    raiz.addEventListener('dragstart', function (e) {
      var el = e.target.closest && e.target.closest('.tj[draggable="true"]');
      if (!el) return;
      empezar(e, el);
      var pista = el.closest('.lt-pista'), a = C.app.buscar(el.getAttribute('data-id'));
      // En una franja de varios meses importa desde qué mes la agarraste
      if (pista && a && a.cuando.tipo === 'rango') arr.desfase = mesBajo(pista, e.clientX, ini, n) - Math.max(a.cuando.desde, ini);
    });
    raiz.addEventListener('dragend', limpiarArrastre);
    raiz.addEventListener('dragover', function (e) {
      var pista = e.target.closest && e.target.closest('.lt-pista');
      if (!pista || !arr.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      var mes = mesBajo(pista, e.clientX, ini, n) - arr.desfase;
      mes = Math.max(1, Math.min(12, mes));
      var sombra = C.$('.lt-sombra');
      if (!sombra) { sombra = document.createElement('div'); sombra.className = 'lt-sombra'; sombra.setAttribute('aria-hidden', 'true'); }
      if (sombra.parentNode !== pista) pista.appendChild(sombra);
      var col = Math.max(1, Math.min(n, mes - ini + 1));
      sombra.style.gridColumn = col + ' / ' + (col + 1);
      sombra.style.gridRow = '1 / -1';
    });
    raiz.addEventListener('drop', function (e) {
      var pista = e.target.closest && e.target.closest('.lt-pista');
      if (!pista || !arr.id) return;
      e.preventDefault();
      var id = arr.id, mes = Math.max(1, Math.min(12, mesBajo(pista, e.clientX, ini, n) - arr.desfase));
      var linea = pista.getAttribute('data-linea');
      limpiarArrastre();
      C.app.soltar(id, { tipo: 'mes', valor: mes }, Infinity, null, { linea: linea });
    });
  }

  // ── Tabla ────────────────────────────────────────────────────────────
  var COLUMNAS = [
    ['asa', ''], ['n', 'N.°'], ['q', 'Trimestre'], ['mes', 'Mes'], ['fecha', 'Fecha'], ['dia', 'Día'],
    ['linea', 'Línea del planning'], ['modalidad', 'Modalidad'], ['tipo', 'Tipo de actividad'], ['titulo', 'Actividad específica'],
    ['publico', 'Público objetivo'], ['lugar', 'Lugar o sede'], ['costo', 'Costo'], ['estado', 'Estado'],
    ['area', 'Área'], ['persona', 'Persona'], ['notas', 'Notas'], ['acc', 'Acciones']
  ];
  V.COLUMNAS = COLUMNAS;

  function opciones(lista, actual, vacio) {
    var nombres = lista.map(function (x) { return typeof x === 'string' ? x : x.nombre; });
    if (actual && nombres.indexOf(actual) < 0) nombres.push(actual);
    return (vacio !== undefined ? '<option value="">' + esc(vacio) + '</option>' : '') + nombres.map(function (x) {
      return '<option value="' + esc(x) + '"' + (x === actual ? ' selected' : '') + '>' + esc(x) + '</option>';
    }).join('');
  }
  function sel(a, campo, lista, vacio, etiqueta) {
    return '<select class="tb-in" data-campo="' + campo + '" aria-label="' + esc(etiqueta + ' de ' + a.titulo) + '">' + opciones(lista, a[campo], vacio) + '</select>';
  }
  function inp(a, campo, etiqueta, extra) {
    return '<input class="tb-in" type="text" data-campo="' + campo + '" value="' + esc(a[campo]) + '" aria-label="' + esc(etiqueta + ' de ' + a.titulo) + '"' + (extra || '') + '>';
  }
  function celdaQ(a) {
    if (a.cuando.tipo === 'rango') return '<span class="tb-txt">' + esc(C.textoQ(a.cuando)) + '</span>';
    var q = C.qDe(a.cuando), html = '<select class="tb-in" data-campo="q" aria-label="' + esc('Trimestre de ' + a.titulo) + '">';
    for (var i = 1; i <= 4; i++) html += '<option value="' + i + '"' + (i === q ? ' selected' : '') + '>Q' + i + '</option>';
    return html + '</select>';
  }
  function celdaMes(a) {
    if (a.cuando.tipo === 'rango') return '<span class="tb-txt">' + esc(C.textoMes(a.cuando)) + '</span>';
    var m = C.mesDe(a.cuando), html = '<select class="tb-in" data-campo="mes" aria-label="' + esc('Mes de ' + a.titulo) + '">';
    if (a.cuando.tipo === 'q') html += '<option value="" selected>Por definir</option>';
    for (var i = 1; i <= 12; i++) html += '<option value="' + i + '"' + (i === m ? ' selected' : '') + '>' + C.MESES[i - 1] + '</option>';
    return html + '</select>';
  }
  function fila(a, n, ed) {
    var L = C.S.datos.listas, av = a.cuando.tipo === 'dia' ? C.avisoDia(a.cuando.fecha) : null;
    var tr = '<tr data-id="' + esc(a.id) + '" class="c-' + C.colorLinea(a.linea) + (C.esCancelada(a) ? ' cancelada' : '') + '">';
    if (!ed) {
      return tr + '<td class="tb-asa"></td><td class="tb-n">' + n + '</td><td>' + esc(C.textoQ(a.cuando)) + '</td><td>' + esc(C.textoMes(a.cuando)) + '</td>' +
        '<td>' + esc(C.fechaTabla(a.cuando)) + (av ? ' <i class="ti ti-alert-triangle tj-aviso" title="' + esc(av.texto) + '" aria-label="' + esc(av.texto) + '"></i>' : '') + '</td>' +
        '<td>' + esc(C.textoDiaSemana(a.cuando)) + '</td><td><span class="tb-linea"><span class="lt-punto" aria-hidden="true"></span>' + esc(a.linea) + '</span></td>' +
        '<td>' + esc(a.modalidad) + '</td><td>' + esc(a.tipo) + '</td><td class="tb-tit">' + esc(a.titulo) + '</td><td>' + esc(a.publico) + '</td><td>' + esc(a.lugar) + '</td>' +
        '<td>' + esc(a.costo) + '</td><td>' + esc(a.estado) + '</td><td>' + esc(a.area) + '</td><td>' + esc(a.persona) + '</td><td class="tb-notas-txt">' + esc(a.notas) + '</td>' +
        '<td class="tb-acc"><button class="btn-ico" type="button" data-abrir="' + esc(a.id) + '" aria-label="' + esc('Ver ficha de ' + a.titulo) + '" title="Ver ficha"><i class="ti ti-eye" aria-hidden="true"></i></button></td></tr>';
    }
    return tr +
      '<td class="tb-asa">' + (C.S.punteroFino ? '<span class="asa" draggable="true" data-asa="' + esc(a.id) + '" title="Arrastra para mover la fila"><i class="ti ti-grip-vertical" aria-hidden="true"></i></span>' : '') + '</td>' +
      '<td class="tb-n">' + n + '</td>' +
      '<td>' + celdaQ(a) + '</td>' +
      '<td>' + celdaMes(a) + '</td>' +
      '<td><button class="tb-fecha" type="button" data-cuando="' + esc(a.id) + '" aria-label="' + esc('Cambiar la fecha de ' + a.titulo + ': ' + C.textoCuando(a.cuando)) + '">' +
        esc(C.fechaTabla(a.cuando)) + (av ? ' <i class="ti ti-alert-triangle tj-aviso" title="' + esc(av.texto) + '" aria-hidden="true"></i>' : '') + '</button></td>' +
      '<td class="tb-dia">' + esc(C.textoDiaSemana(a.cuando)) + '</td>' +
      '<td class="tb-linea-c">' + sel(a, 'linea', L.lineas, undefined, 'Línea') + '</td>' +
      '<td>' + sel(a, 'modalidad', L.modalidades, undefined, 'Modalidad') + '</td>' +
      '<td>' + inp(a, 'tipo', 'Tipo de actividad', ' list="dl-tipos"') + '</td>' +
      '<td class="tb-tit">' + inp(a, 'titulo', 'Nombre') + '</td>' +
      '<td>' + inp(a, 'publico', 'Público objetivo') + '</td>' +
      '<td>' + inp(a, 'lugar', 'Lugar o sede') + '</td>' +
      '<td>' + sel(a, 'costo', L.costos, 'Sin definir', 'Costo') + '</td>' +
      '<td>' + sel(a, 'estado', L.estados, undefined, 'Estado') + '</td>' +
      '<td>' + sel(a, 'area', L.areas, 'Sin área', 'Área') + '</td>' +
      '<td>' + inp(a, 'persona', 'Persona') + '</td>' +
      '<td class="tb-notas"><textarea class="tb-in" rows="1" data-campo="notas" aria-label="' + esc('Notas de ' + a.titulo) + '">' + esc(a.notas) + '</textarea></td>' +
      '<td class="tb-acc"><span class="tb-acc-in">' +
        '<button class="btn-ico" type="button" data-abrir="' + esc(a.id) + '" aria-label="' + esc('Abrir ficha de ' + a.titulo) + '" title="Abrir ficha"><i class="ti ti-pencil" aria-hidden="true"></i></button>' +
        '<button class="btn-ico" type="button" data-duplicar="' + esc(a.id) + '" aria-label="' + esc('Duplicar ' + a.titulo) + '" title="Duplicar"><i class="ti ti-copy" aria-hidden="true"></i></button>' +
        '<button class="btn-ico rojo" type="button" data-eliminar="' + esc(a.id) + '" aria-label="' + esc('Eliminar ' + a.titulo) + '" title="Eliminar"><i class="ti ti-trash" aria-hidden="true"></i></button>' +
      '</span></td></tr>';
  }
  function cabeceraQ(q, n, cols) {
    var titulo = q ? 'Q' + q + ': ' + C.MESES[q * 3 - 3].toLowerCase() + ' a ' + C.MESES[q * 3 - 1].toLowerCase() : '';
    return '<tr class="tb-grupo"><th colspan="' + cols + '" scope="colgroup"><span class="tb-grupo-in">' + esc(C.mayus(titulo)) + '<small>' + n + (n === 1 ? ' actividad' : ' actividades') + '</small></span></th></tr>';
  }
  function grupoDe(a) { return C.qDeMes(C.mesesDe(a.cuando)[0]); }

  V.tabla = function (cont) {
    var S = C.S, lista = C.ordenar(V.visibles()), ed = C.app.puedeEditar();
    if (!lista.length) {
      cont.innerHTML = '<div class="bloque vacio-msg">' + (V.hayFiltros() ? 'Ninguna actividad coincide con los filtros.' : 'Aún no hay actividades.') + '</div>';
      return;
    }
    if (S.angosto) { tablaLista(cont, lista); return; }
    var scroll = C.$('.tb-scroll', cont), izq = scroll ? scroll.scrollLeft : 0, arriba = scroll ? scroll.scrollTop : 0;
    var conteo = {};
    lista.forEach(function (a) { var g = grupoDe(a); conteo[g] = (conteo[g] || 0) + 1; });
    var html = '<div class="tb-scroll"><table class="tb' + (ed ? ' editable' : '') + '"><thead><tr>' +
      COLUMNAS.map(function (c) { return '<th scope="col" class="th-' + c[0] + '">' + (c[0] === 'asa' ? '<span class="sr">Mover</span>' : esc(c[1])) + '</th>'; }).join('') +
      '</tr></thead><tbody>';
    var grupo = 0, n = 0;
    lista.forEach(function (a) {
      var g = grupoDe(a);
      if (g !== grupo) { grupo = g; html += cabeceraQ(g, conteo[g], COLUMNAS.length); }
      html += fila(a, ++n, ed);
    });
    html += '</tbody></table></div>';
    if (ed) html += '<datalist id="dl-tipos">' + S.datos.listas.tipos.map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist>';
    cont.innerHTML = html;
    scroll = C.$('.tb-scroll', cont);
    scroll.scrollLeft = izq;
    scroll.scrollTop = arriba;
    if (ed && S.punteroFino) arrastreTabla(cont);
  };

  // En celular, cada actividad es una fila que abre la ficha
  function tablaLista(cont, lista) {
    var html = '<div class="tl">', grupo = 0;
    lista.forEach(function (a) {
      var g = grupoDe(a);
      if (g !== grupo) { grupo = g; html += '<h3 class="tl-grupo">Q' + g + ': ' + C.MESES[g * 3 - 3].toLowerCase() + ' a ' + C.MESES[g * 3 - 1].toLowerCase() + '</h3>'; }
      var av = a.cuando.tipo === 'dia' ? C.avisoDia(a.cuando.fecha) : null;
      html += '<button class="tl-fila c-' + C.colorLinea(a.linea) + (C.esCancelada(a) ? ' cancelada' : '') + '" type="button" data-abrir="' + esc(a.id) + '">' +
        '<span class="tl-fecha">' + esc(C.textoCuando(a.cuando)) + (av ? ' <i class="ti ti-alert-triangle tj-aviso" aria-hidden="true"></i>' : '') + chipEstado(a) + '</span>' +
        '<span class="tl-tit">' + esc(a.titulo) + '</span>' +
        '<span class="tl-meta"><span class="tb-linea"><span class="lt-punto" aria-hidden="true"></span>' + esc(a.linea) + '</span>' +
        '<span><i class="ti ti-' + C.iconoModalidad(a.modalidad) + '" aria-hidden="true"></i> ' + esc(a.modalidad) + '</span></span>' +
      '</button>';
    });
    cont.innerHTML = html + '</div>';
  }

  // Arrastrar filas: la fila toma el mes (o el "sin mes") de la fila donde la sueltas
  function arrastreTabla(raiz) {
    var tbody = C.$('tbody', raiz);
    tbody.addEventListener('dragstart', function (e) {
      var asa = e.target.closest && e.target.closest('[data-asa]');
      if (!asa) return;
      var tr = asa.closest('tr');
      arr.id = asa.getAttribute('data-asa');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', arr.id); e.dataTransfer.setDragImage(tr, 24, 18); } catch (x) { /* nada */ }
      setTimeout(function () { tr.classList.add('arrastrando'); document.body.classList.add('con-arrastre'); }, 0);
    });
    tbody.addEventListener('dragend', limpiarArrastre);
    tbody.addEventListener('dragover', function (e) {
      if (!arr.id) return;
      var tr = e.target.closest && e.target.closest('tr[data-id]');
      if (!tr) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      var r = tr.getBoundingClientRect(), antes = e.clientY < r.top + r.height / 2;
      C.$$('.soltar-antes, .soltar-despues', tbody).forEach(function (x) { if (x !== tr) x.classList.remove('soltar-antes', 'soltar-despues'); });
      tr.classList.toggle('soltar-antes', antes);
      tr.classList.toggle('soltar-despues', !antes);
    });
    tbody.addEventListener('drop', function (e) {
      if (!arr.id) return;
      var tr = e.target.closest && e.target.closest('tr[data-id]');
      if (!tr) return;
      e.preventDefault();
      var r = tr.getBoundingClientRect(), antes = e.clientY < r.top + r.height / 2;
      var id = arr.id, destino = C.app.buscar(tr.getAttribute('data-id'));
      limpiarArrastre();
      if (!destino || destino.id === id) return;
      var zona = V.zonaDe(destino), ids = V.idsDeZona(zona).filter(function (x) { return x !== id; });
      var i = ids.indexOf(destino.id);
      C.app.soltar(id, zona, i < 0 ? 0 : (antes ? i : i + 1), ids);
    });
  }

  // ── Resumen de metas ─────────────────────────────────────────────────
  V.contar = function () {
    var d = C.S.datos, r = { q: [], fin: {} };
    for (var q = 1; q <= 4; q++) r.q[q] = { presenciales: 0, virtuales: 0, total: 0 };
    d.actividades.forEach(function (a) {
      if (C.esCancelada(a)) return;
      r.fin[a.tipo] = (r.fin[a.tipo] || 0) + 1;
      if (a.cuando.tipo === 'rango') {
        // Una franja suma en cada Q que toca, pero no cuenta para las metas de presenciales y virtuales
        var meses = C.mesesDe(a.cuando);
        for (var qq = C.qDeMes(meses[0]); qq <= C.qDeMes(meses[1]); qq++) r.q[qq].total++;
        return;
      }
      var q = C.qDe(a.cuando);
      if (!q) return;
      r.q[q].total++;
      var l = C.lineaDe(a.linea);
      if (!l || !l.metas) return;
      var mod = C.normal(a.modalidad);
      if (mod === 'presencial') r.q[q].presenciales++;
      else if (mod === 'virtual') r.q[q].virtuales++;
    });
    return r;
  };
  function cifra(nombre, n, meta) {
    var ok = n >= meta;
    return '<div class="rs-m ' + (ok ? 'ok' : 'falta') + '"><span>' + esc(nombre) + '</span><strong>' + n + ' de ' + meta + '</strong>' +
      '<i class="ti ti-' + (ok ? 'circle-check' : 'circle-dashed') + '" aria-hidden="true"></i></div>';
  }
  V.resumen = function (cont) {
    var M = C.S.datos.metas, c = V.contar();
    var html = '<div class="rs"><div class="rs-qs">';
    for (var q = 1; q <= 4; q++) {
      html += '<div class="rs-q"><div class="rs-t"><strong>Q' + q + '</strong><span>' + c.q[q].total + (c.q[q].total === 1 ? ' actividad' : ' actividades') + '</span></div>' +
        cifra('Presenciales', c.q[q].presenciales, M.presenciales[q - 1]) + cifra('Virtuales', c.q[q].virtuales, M.virtuales[q - 1]) + '</div>';
    }
    html += '</div>';
    if (M.financiamiento.length) {
      html += '<div class="rs-fin"><span class="rs-fin-t">Financiamiento del año</span><div class="rs-fin-l">' + M.financiamiento.map(function (f) {
        var n = c.fin[f.tipo] || 0, ok = n >= f.meta;
        return '<span class="rs-chip ' + (ok ? 'ok' : 'falta') + '">' + esc(f.tipo) + ': <strong>' + n + ' de ' + f.meta + '</strong></span>';
      }).join('') + '</div></div>';
    }
    cont.innerHTML = html + '</div>';
  };

  // ── Leyenda que también filtra ───────────────────────────────────────
  V.leyenda = function (cont) {
    var S = C.S, L = S.datos.listas, f = S.filtros;
    var conL = Object.keys(f.lineas).length > 0, conM = Object.keys(f.modalidades).length > 0;
    function ayuda(con, off) { return !con ? 'Ver solo esta' : off ? 'Mostrar también' : 'Ocultar'; }
    var html = '<div class="lg-grupo" role="group" aria-label="Líneas del planning"><span class="lg-t">Líneas</span>' + L.lineas.map(function (l) {
      var off = !!f.lineas[l.nombre];
      return '<button type="button" class="lg-it c-' + l.color + (off ? ' apagado' : '') + '" data-filtro-linea="' + esc(l.nombre) + '" aria-pressed="' + (conL && !off) + '" title="' + ayuda(conL, off) + '">' +
        '<span class="lt-punto" aria-hidden="true"></span>' + esc(l.nombre) + '</button>';
    }).join('') + '</div>' +
    '<div class="lg-grupo" role="group" aria-label="Modalidades"><span class="lg-t">Modalidad</span>' + L.modalidades.map(function (m) {
      var off = !!f.modalidades[m.nombre];
      return '<button type="button" class="lg-it' + (off ? ' apagado' : '') + '" data-filtro-mod="' + esc(m.nombre) + '" aria-pressed="' + (conM && !off) + '" title="' + ayuda(conM, off) + '">' +
        '<i class="ti ti-' + m.icono + '" aria-hidden="true"></i>' + esc(m.nombre) + '</button>';
    }).join('') +
    '<span class="lg-it fijo"><i class="ti ti-alert-triangle tj-aviso" aria-hidden="true"></i>Feriado o fin de semana largo</span>' +
    '<span class="lg-it fijo"><span class="lg-pd" aria-hidden="true"></span>Fecha por definir</span></div>';
    cont.innerHTML = html;
  };
})(window.RCRM = window.RCRM || {});
