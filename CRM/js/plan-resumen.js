/* =====================================================================
   RUMBO CRM · Planificación: resumen
   Cifras del año, metas por trimestre, actividades por mes (presencial,
   virtual y otra modalidad), por línea, por estado y por tipo de actividad.
   Cuenta todas las actividades menos las canceladas, sin filtros.
   ===================================================================== */
(function (C) {
  'use strict';

  var esc = C.esc;
  var R = C.resumen = {};

  function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
  function pct(n, total) { return total ? Math.round(n * 100 / total) : 0; }

  // ── Cálculo ──────────────────────────────────────────────────────────
  R.calcular = function () {
    var d = C.S.datos, M = d.metas, q, m;
    var r = {
      total: 0, canceladas: 0, presenciales: 0, virtuales: 0, otras: 0, porDefinir: 0,
      meses: [], q: [], lineas: {}, estados: {}, tipos: {}, porNombre: {},
      metas: { cumplidas: 0, total: 0 }
    };
    for (m = 1; m <= 12; m++) r.meses[m] = { p: 0, v: 0, o: 0, t: 0 };
    for (q = 1; q <= 4; q++) r.q[q] = { total: 0, presenciales: 0, virtuales: 0 };
    var cuenta = C.vistas.contar();
    d.actividades.forEach(function (a) {
      if (C.esCancelada(a)) { r.canceladas++; return; }
      var c = a.cuando, pres = C.esPresencial(a), virt = !pres && C.esVirtual(a), clave = pres ? 'p' : virt ? 'v' : 'o';
      r.total++;
      if (pres) r.presenciales++; else if (virt) r.virtuales++; else r.otras++;
      if (c.tipo === 'mes' || c.tipo === 'q' || c.tipo === 'rango') r.porDefinir++;
      for (m = 1; m <= 12; m++) if (C.tocaMes(c, m)) { r.meses[m][clave]++; r.meses[m].t++; }
      r.lineas[a.linea] = (r.lineas[a.linea] || 0) + 1;
      r.estados[a.estado] = (r.estados[a.estado] || 0) + 1;
      var k = a.linea + '\u0001' + a.tipo;
      var t = r.tipos[k] || (r.tipos[k] = { total: 0, p: 0, v: 0 });
      t.total++;
      if (pres) t.p++; else if (virt) t.v++;
      if (a.tipo) r.porNombre[a.tipo] = (r.porNombre[a.tipo] || 0) + 1;
    });
    for (q = 1; q <= 4; q++) {
      r.q[q] = cuenta.q[q];
      [['presenciales', M.presenciales[q - 1]], ['virtuales', M.virtuales[q - 1]]].forEach(function (x) {
        if (!x[1]) return;
        r.metas.total++;
        if (cuenta.q[q][x[0]] >= x[1]) r.metas.cumplidas++;
      });
    }
    M.financiamiento.forEach(function (f) {
      if (!f.meta) return;
      r.metas.total++;
      if ((r.porNombre[f.tipo] || 0) >= f.meta) r.metas.cumplidas++;
    });
    return r;
  };

  // ── Piezas ───────────────────────────────────────────────────────────
  function cifra(valor, etiqueta, nota, clase) {
    return '<div class="rs-kpi' + (clase ? ' ' + clase : '') + '"><span class="rs-kpi-l">' + esc(etiqueta) + '</span>' +
      '<span class="rs-kpi-v">' + valor + '</span>' + (nota ? '<span class="rs-kpi-n">' + esc(nota) + '</span>' : '') + '</div>';
  }
  function medidor(n, meta, nombre) {
    var ok = n >= meta, ancho = meta ? Math.min(100, Math.round(n * 100 / meta)) : 0;
    return '<div class="rs-med ' + (ok ? 'ok' : 'falta') + '">' +
      '<span class="rs-med-l">' + esc(nombre) + '</span>' +
      '<span class="rs-med-b" aria-hidden="true"><span style="width:' + ancho + '%"></span></span>' +
      '<span class="rs-med-v">' + n + ' de ' + meta + '<i class="ti ti-' + (ok ? 'circle-check' : 'circle-dashed') + '" aria-hidden="true"></i>' +
      '<span class="sr">' + (ok ? ', meta cumplida' : ', falta') + '</span></span></div>';
  }
  function barras(filas, max) {
    // filas: [{ nombre, n, color }] en una lista de medidores con un solo color
    return '<ul class="rs-lista">' + filas.map(function (f) {
      return '<li class="c-' + f.color + '"><span class="rs-lista-n"><span class="lt-punto" aria-hidden="true"></span>' + esc(f.nombre) + '</span>' +
        '<span class="rs-lista-b" aria-hidden="true"><span style="width:' + (max ? Math.max(f.n ? 2 : 0, Math.round(f.n * 100 / max)) : 0) + '%"></span></span>' +
        '<span class="rs-lista-v">' + f.n + '</span></li>';
    }).join('') + '</ul>';
  }

  // Columnas apiladas por mes: presencial, virtual y otra modalidad
  var SERIES = [['p', 'Presencial'], ['v', 'Virtual'], ['o', 'Otra modalidad']];
  function graficoMeses(r) {
    var max = 0, m;
    for (m = 1; m <= 12; m++) max = Math.max(max, r.meses[m].t);
    var tope = Math.max(4, Math.ceil(max / 4) * 4), marcas = [tope, tope / 2, 0];
    var html = '<div class="rs-leyenda" aria-hidden="true">' + SERIES.map(function (s) {
      return '<span><span class="rs-cuadro s-' + s[0] + '"></span>' + s[1] + '</span>';
    }).join('') + '</div>' +
      '<div class="rs-graf"><div class="rs-eje" aria-hidden="true">' + marcas.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
      '<div class="rs-plot"><div class="rs-guias" aria-hidden="true"><span></span><span></span><span></span></div><div class="rs-cols">';
    for (m = 1; m <= 12; m++) {
      var x = r.meses[m], partes = [];
      SERIES.forEach(function (s) { if (x[s[0]]) partes.push(s[1] + ' ' + x[s[0]]); });
      var etiqueta = C.MESES[m - 1] + ': ' + plural(x.t, 'actividad', 'actividades') + (partes.length ? '. ' + partes.join(', ') : '') + '.';
      html += '<div class="rs-col' + (m % 3 === 0 && m < 12 ? ' fin-q' : '') + '" tabindex="0" role="img" aria-label="' + esc(etiqueta) + '" data-tip="' + esc(etiqueta) + '">' +
        '<span class="rs-pila" style="height:' + (x.t / tope * 100) + '%">' +
          (x.t ? '<span class="rs-tot">' + x.t + '</span>' : '') +
          SERIES.slice().reverse().map(function (s) {
            return x[s[0]] ? '<span class="rs-seg s-' + s[0] + '" style="flex-grow:' + x[s[0]] + '"></span>' : '';
          }).join('') +
        '</span><span class="rs-mes">' + C.mayus(C.MESES_CORTOS[m - 1]) + '</span></div>';
    }
    html += '</div></div></div><div class="rs-qeje" aria-hidden="true"><span>Q1</span><span>Q2</span><span>Q3</span><span>Q4</span></div>' +
      '<div class="rs-tip" role="presentation" hidden></div>';
    // Los mismos números en una tabla
    html += '<details class="rs-tabla"><summary>Ver los números en una tabla</summary><div class="rs-tabla-in"><table><thead><tr><th scope="col">Mes</th>' +
      SERIES.map(function (s) { return '<th scope="col">' + s[1] + '</th>'; }).join('') + '<th scope="col">Total</th></tr></thead><tbody>';
    for (m = 1; m <= 12; m++) {
      html += '<tr><th scope="row">' + C.MESES[m - 1] + '</th>' + SERIES.map(function (s) { return '<td>' + r.meses[m][s[0]] + '</td>'; }).join('') + '<td><strong>' + r.meses[m].t + '</strong></td></tr>';
    }
    return html + '</tbody></table></div></details>';
  }

  function tablaTipos(r) {
    var d = C.S.datos, metas = {};
    d.metas.financiamiento.forEach(function (f) { metas[f.tipo] = f.meta; });
    var html = '<div class="rs-tt-wrap"><table class="rs-tt"><thead><tr><th scope="col">Tipo de actividad</th><th scope="col" class="num"><span class="solo-ancho">Actividades</span><span class="solo-angosto">Total</span></th>' +
      '<th scope="col" class="num rs-op">Presenciales</th><th scope="col" class="num rs-op">Virtuales</th><th scope="col" class="rs-meta-c">Meta del año</th></tr></thead>';
    d.listas.lineas.forEach(function (l) {
      var filas = d.listas.tipos.filter(function (t) { return t.linea === l.nombre; }).map(function (t) { return t.nombre; });
      if (r.tipos[l.nombre + '\u0001']) filas.push('');
      filas = filas.filter(function (n) { return r.tipos[l.nombre + '\u0001' + n] || (n && metas[n]); });
      if (!filas.length) return;
      html += '<tbody class="c-' + l.color + '"><tr class="rs-tt-l"><th scope="colgroup" colspan="5"><span class="lt-punto" aria-hidden="true"></span>' + esc(l.nombre) +
        '<small>' + plural(r.lineas[l.nombre] || 0, 'actividad', 'actividades') + '</small></th></tr>';
      filas.forEach(function (n) {
        var t = r.tipos[l.nombre + '\u0001' + n] || { total: 0, p: 0, v: 0 }, meta = n ? metas[n] : 0;
        var hecho = n ? (r.porNombre[n] || 0) : 0, ok = hecho >= meta;
        html += '<tr><th scope="row">' + (n ? esc(n) : '<span class="rs-sin">Sin tipo</span>') + '</th><td class="num">' + t.total + '</td>' +
          '<td class="num rs-op">' + t.p + '</td><td class="num rs-op">' + t.v + '</td><td class="rs-meta-c">' +
          (meta ? '<span class="rs-meta ' + (ok ? 'ok' : 'falta') + '"><span class="rs-med-b" aria-hidden="true"><span style="width:' + Math.min(100, Math.round(hecho * 100 / meta)) + '%"></span></span>' +
            hecho + ' de ' + meta + '<i class="ti ti-' + (ok ? 'circle-check' : 'circle-dashed') + '" aria-hidden="true"></i><span class="sr">' + (ok ? ', cumplida' : ', falta') + '</span></span>'
            : '') + '</td></tr>';
      });
      html += '</tbody>';
    });
    return html + '</table></div>';
  }

  // ── Pintar ───────────────────────────────────────────────────────────
  R.pintar = function (cont) {
    var d = C.S.datos, M = d.metas, r = R.calcular();
    if (!d.actividades.length) {
      cont.innerHTML = '<div class="bloque vacio-msg">Aún no hay actividades. Agrega la primera con Nueva actividad.</div>';
      return;
    }
    var html = '<div class="rs2">';
    html += '<div class="rs-kpis">' +
      cifra(r.total, 'Actividades del año', r.canceladas ? 'Sin contar ' + plural(r.canceladas, 'cancelada', 'canceladas') : 'En ' + plural(d.listas.lineas.length, 'línea', 'líneas')) +
      cifra(r.presenciales, 'Presenciales', pct(r.presenciales, r.total) + ' % del total') +
      cifra(r.virtuales, 'Virtuales', pct(r.virtuales, r.total) + ' % del total') +
      cifra(r.metas.cumplidas + '<small> de ' + r.metas.total + '</small>', 'Metas cumplidas', r.metas.total - r.metas.cumplidas ? 'Faltan ' + (r.metas.total - r.metas.cumplidas) : 'Todas al día', r.metas.cumplidas >= r.metas.total ? 'ok' : '') +
      cifra(r.porDefinir, 'Sin día exacto', 'Con mes o trimestre por definir') +
      '</div>';

    html += '<section class="rs-sec" aria-labelledby="rsQ"><div class="rs-sec-cab"><h2 id="rsQ">Metas por trimestre</h2>' +
      '<p class="rs-nota">Cuentan las líneas marcadas en Parámetros. Cada actividad suma una vez, en el Q en que empieza.</p></div><div class="rs-qs">';
    for (var q = 1; q <= 4; q++) {
      html += '<div class="rs-q"><div class="rs-q-cab"><strong>Q' + q + '</strong><span>' + C.MESES[q * 3 - 3] + ' a ' + C.MESES[q * 3 - 1].toLowerCase() + '</span>' +
        '<em>' + plural(r.q[q].total, 'actividad', 'actividades') + '</em></div>' +
        medidor(r.q[q].presenciales, M.presenciales[q - 1], 'Presenciales') + medidor(r.q[q].virtuales, M.virtuales[q - 1], 'Virtuales') + '</div>';
    }
    html += '</div></section>';

    var lineas = d.listas.lineas.map(function (l) { return { nombre: l.nombre, n: r.lineas[l.nombre] || 0, color: l.color }; });
    var estados = d.listas.estados.filter(function (e) { return !/^cancelad/.test(C.normal(e.nombre)); })
      .map(function (e) { return { nombre: e.nombre, n: r.estados[e.nombre] || 0, color: e.color }; });
    var maxL = Math.max.apply(null, lineas.map(function (x) { return x.n; }).concat(1));
    var maxE = Math.max.apply(null, estados.map(function (x) { return x.n; }).concat(1));

    html += '<div class="rs-dos">' +
      '<section class="rs-sec rs-sec-mes" aria-labelledby="rsM"><div class="rs-sec-cab"><h2 id="rsM">Actividades por mes</h2>' +
        '<p class="rs-nota">Lo que dura varios meses cuenta en cada mes que toca.</p></div>' + graficoMeses(r) + '</section>' +
      '<section class="rs-sec" aria-labelledby="rsL"><div class="rs-sec-cab"><h2 id="rsL">Por línea</h2></div>' + barras(lineas, maxL) +
        '<div class="rs-sec-cab rs-sub"><h2 id="rsE">Por estado</h2></div>' + barras(estados, maxE) + '</section>' +
      '</div>';

    html += '<section class="rs-sec" aria-labelledby="rsT"><div class="rs-sec-cab"><h2 id="rsT">Por tipo de actividad</h2>' +
      '<p class="rs-nota">Las metas del año se definen en Parámetros.</p></div>' + tablaTipos(r) + '</section>';

    cont.innerHTML = html + '</div>';
    enlazarTip(cont);
  };

  // Detalle de cada mes al pasar el mouse o con el teclado
  function enlazarTip(cont) {
    var graf = C.$('.rs-sec-mes', cont), tip = C.$('.rs-tip', cont);
    if (!graf || !tip) return;
    function mostrar(col) {
      tip.textContent = col.getAttribute('data-tip');
      tip.hidden = false;
      var g = graf.getBoundingClientRect(), c = col.getBoundingClientRect();
      var x = c.left - g.left + c.width / 2, ancho = tip.offsetWidth;
      tip.style.left = Math.max(4, Math.min(g.width - ancho - 4, x - ancho / 2)) + 'px';
      tip.style.top = Math.max(0, c.top - g.top + 8) + 'px';
    }
    function ocultar() { tip.hidden = true; }
    C.$$('.rs-col', graf).forEach(function (col) {
      col.addEventListener('pointerenter', function () { mostrar(col); });
      col.addEventListener('pointerleave', ocultar);
      col.addEventListener('focus', function () { mostrar(col); });
      col.addEventListener('blur', ocultar);
    });
  }
})(window.RCRM = window.RCRM || {});
