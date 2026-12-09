/* =====================================================================
   RUMBO CRM · Planificación: parámetros
   Tres secciones que se guardan al momento (y se pueden deshacer):
   - Tipos de actividad: cada tipo pertenece a una línea ("Rifa" es de
     Financiamiento). Cambiar su nombre o su línea actualiza sus actividades.
   - Metas: presenciales y virtuales por trimestre, y metas del año por tipo.
   - Listas: líneas, modalidades, estados, costos y áreas.
   ===================================================================== */
(function (C) {
  'use strict';

  var $$ = C.$$, esc = C.esc;
  var P = C.parametros = {};
  var SECCIONES = [['tipos', 'Tipos de actividad', 'ti-category', 'Tipos'], ['metas', 'Metas', 'ti-target'], ['listas', 'Listas', 'ti-list-details']];
  var LISTAS = {
    lineas: { titulo: 'Líneas del planning', uno: 'línea', nueva: 'Nueva línea', campo: 'linea', obligatoria: true, color: true,
      ayuda: 'El color se usa en el tablero, la línea de tiempo y la tabla. "Cuenta en metas" suma sus actividades presenciales y virtuales a las metas por trimestre.' },
    modalidades: { titulo: 'Modalidades', uno: 'modalidad', nueva: 'Nueva modalidad', campo: 'modalidad', obligatoria: true, icono: true,
      ayuda: 'El ícono aparece en cada tarjeta. Las metas cuentan las modalidades cuyo nombre empieza con "Presencial" o "Virtual".' },
    estados: { titulo: 'Estados', uno: 'estado', nueva: 'Nuevo estado', campo: 'estado', obligatoria: true, color: true,
      ayuda: 'Las actividades con un estado que empieza con "Cancelada" no cuentan en el resumen ni en las metas.' },
    costos: { titulo: 'Costos', uno: 'costo', nueva: 'Nueva opción de costo', campo: 'costo', ayuda: 'Opciones para la columna Costo.' },
    areas: { titulo: 'Áreas', uno: 'área', nueva: 'Nueva área', campo: 'area', ayuda: 'Áreas del equipo que pueden ser responsables.' }
  };
  var ORDEN_LISTAS = ['lineas', 'modalidades', 'estados', 'costos', 'areas'];

  function S() { return C.S; }
  function datos() { return C.S.datos; }
  function nombreDe(x) { return typeof x === 'string' ? x : x.nombre; }
  function limpio(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
  function cambiar(etiqueta, fn) { return C.app.cambiar(etiqueta, fn); }
  function ok(texto) { C.toast(texto, 'ok', C.app.DESHACER); }
  // En los campos ya guardados se vuelve al valor anterior; en los formularios de "agregar" se deja lo escrito para corregirlo
  function error(texto, campo) {
    C.toast(texto, 'error');
    if (campo) {
      if (campo.tagName === 'INPUT' && !campo.closest('form')) campo.value = campo.defaultValue;
      campo.classList.add('invalido');
      campo.focus();
    }
  }

  // ── Usos ─────────────────────────────────────────────────────────────
  function usosTipo(t) {
    return datos().actividades.filter(function (a) { return a.tipo === t.nombre && a.linea === t.linea; }).length;
  }
  function usosLista(clave, nombre) {
    var campo = LISTAS[clave].campo;
    return datos().actividades.filter(function (a) { return a[campo] === nombre; }).length;
  }
  function tiposDeLinea(nombre) { return datos().listas.tipos.filter(function (t) { return t.linea === nombre; }).length; }

  // ── Pintar ───────────────────────────────────────────────────────────
  P.pintar = function (cont) {
    var ed = C.app.puedeEditar(), sec = S().paramSec || 'tipos';
    var html = '<div class="pm' + (ed ? '' : ' solo-ver') + '">' +
      '<div class="seg pm-tabs" role="tablist" aria-label="Secciones de parámetros">' + SECCIONES.map(function (s) {
        var on = s[0] === sec;
        return '<button type="button" role="tab" data-psec="' + s[0] + '" class="' + (on ? 'on' : '') + '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-foco="psec-' + s[0] + '">' +
          '<i class="ti ' + s[2] + '" aria-hidden="true"></i> ' + (s[3] ? '<span class="solo-ancho">' + s[1] + '</span><span class="solo-angosto">' + s[3] + '</span>' : s[1]) + '</button>';
      }).join('') + '</div>' +
      (ed ? '' : '<p class="pm-aviso"><i class="ti ti-eye" aria-hidden="true"></i> Solo puedes ver. Tu clave no permite guardar cambios.</p>') +
      '<fieldset class="pm-cuerpo"' + (ed ? '' : ' disabled') + '><legend class="sr">' + esc(SECCIONES.filter(function (s) { return s[0] === sec; })[0][1]) + '</legend>' +
      (sec === 'metas' ? htmlMetas(ed) : sec === 'listas' ? htmlListas(ed) : htmlTipos(ed)) +
      '</fieldset></div>';
    cont.innerHTML = html;
  };

  function opcionesLineas(actual) {
    return datos().listas.lineas.map(function (l) {
      return '<option value="' + esc(l.nombre) + '"' + (l.nombre === actual ? ' selected' : '') + '>' + esc(l.nombre) + '</option>';
    }).join('');
  }
  function botonesOrden(pref, i, primero, ultimo, nombre) {
    return '<button class="btn-ico" type="button" data-' + pref + '-subir="' + i + '" data-foco="' + pref + '-' + i + '-sub" aria-label="Subir ' + esc(nombre) + '" title="Subir"' + (primero ? ' disabled' : '') + '><i class="ti ti-chevron-up" aria-hidden="true"></i></button>' +
      '<button class="btn-ico" type="button" data-' + pref + '-bajar="' + i + '" data-foco="' + pref + '-' + i + '-baj" aria-label="Bajar ' + esc(nombre) + '" title="Bajar"' + (ultimo ? ' disabled' : '') + '><i class="ti ti-chevron-down" aria-hidden="true"></i></button>';
  }

  // Tipos de actividad agrupados por línea
  function htmlTipos(ed) {
    var d = datos(), L = d.listas;
    var html = '<div class="pm-cab"><p class="pm-intro">Cada tipo de actividad pertenece a una línea. Al elegir el tipo en una actividad, la línea se pone sola. ' +
      'Si cambias el nombre o la línea de un tipo, se actualizan todas sus actividades.</p></div>';
    if (ed) {
      html += '<form class="pm-nuevo" data-form="tipo" novalidate>' +
        '<div class="campo"><label class="form-label" for="pm-tn">Nuevo tipo de actividad</label><input class="form-input" id="pm-tn" maxlength="120" placeholder="Ej.: Rifa" autocomplete="off" data-foco="t-nuevo-n"></div>' +
        '<div class="campo"><label class="form-label" for="pm-tl">Línea</label><select class="form-select" id="pm-tl" data-foco="t-nuevo-l">' + opcionesLineas(S().paramLinea || L.lineas[0].nombre) + '</select></div>' +
        '<button class="btn btn-primary" type="submit" data-foco="t-nuevo-b"><i class="ti ti-plus" aria-hidden="true"></i> Agregar tipo</button></form>';
    }
    html += '<div class="pm-grupos">';
    L.lineas.forEach(function (l) {
      var filas = [];
      L.tipos.forEach(function (t, i) { if (t.linea === l.nombre) filas.push(i); });
      html += '<section class="pm-grupo c-' + l.color + '" aria-label="' + esc('Tipos de ' + l.nombre) + '">' +
        '<header class="pm-grupo-cab"><span class="lt-punto" aria-hidden="true"></span><h3>' + esc(l.nombre) + '</h3><small>' + plural(filas.length, 'tipo', 'tipos') + '</small></header>';
      if (!filas.length) html += '<p class="pm-vacio">Esta línea aún no tiene tipos.</p>';
      filas.forEach(function (i, k) {
        var t = L.tipos[i], n = usosTipo(t);
        html += '<div class="pm-fila">' +
          '<label class="sr" for="pm-t' + i + '">Nombre del tipo</label>' +
          '<input class="form-input pm-nom" id="pm-t' + i + '" data-t-nombre="' + i + '" data-foco="t-' + i + '-n" value="' + esc(t.nombre) + '" maxlength="120" autocomplete="off">' +
          '<label class="sr" for="pm-tl' + i + '">Línea de ' + esc(t.nombre) + '</label>' +
          '<select class="form-select pm-sel" id="pm-tl' + i + '" data-t-linea="' + i + '" data-foco="t-' + i + '-l">' + opcionesLineas(t.linea) + '</select>' +
          '<span class="pm-usos">' + (n ? plural(n, 'actividad', 'actividades') : 'Sin uso') + '</span>' +
          (ed ? '<span class="pm-acc">' + botonesOrden('t', i, k === 0, k === filas.length - 1, t.nombre) +
            '<button class="btn-ico rojo" type="button" data-t-borrar="' + i + '" data-foco="t-' + i + '-b" aria-label="Borrar ' + esc(t.nombre) + '" title="Borrar"><i class="ti ti-trash" aria-hidden="true"></i></button></span>' : '') +
        '</div>';
      });
      html += '</section>';
    });
    return html + '</div>';
  }

  // Metas por trimestre y por tipo
  function htmlMetas(ed) {
    var d = datos(), M = d.metas, cuenta = C.vistas.contar(), html = '';
    var porNombre = {};
    d.actividades.forEach(function (a) { if (a.tipo && !C.esCancelada(a)) porNombre[a.tipo] = (porNombre[a.tipo] || 0) + 1; });
    html += '<section class="pm-card"><h3>Metas por trimestre</h3>' +
      '<p class="pm-nota">Cuentan las actividades presenciales y virtuales de las líneas marcadas con "Cuenta en metas" (en Listas). Cada actividad suma una vez, en el Q en que empieza. No cuentan las canceladas.</p>' +
      '<div class="pm-qs">';
    for (var q = 1; q <= 4; q++) {
      html += '<div class="pm-q"><div class="pm-q-t">Q' + q + '<small>' + C.MESES[q * 3 - 3] + ' a ' + C.MESES[q * 3 - 1].toLowerCase() + '</small></div>' +
        campoMeta('presenciales', q, M.presenciales[q - 1], cuenta.q[q].presenciales, 'Presenciales') +
        campoMeta('virtuales', q, M.virtuales[q - 1], cuenta.q[q].virtuales, 'Virtuales') + '</div>';
    }
    html += '</div></section>';

    var conMeta = {}, nombres = C.nombresDeTipos();
    html += '<section class="pm-card"><h3>Metas del año por tipo de actividad</h3>' +
      '<p class="pm-nota">Cuenta todas las actividades de ese tipo en el año, sin las canceladas. Se ven en el Resumen.</p>';
    if (M.financiamiento.length) {
      html += '<div class="pm-metas-t">' + M.financiamiento.map(function (f, i) {
        conMeta[f.tipo] = 1;
        var n = porNombre[f.tipo] || 0, logrado = n >= f.meta;
        return '<div class="pm-fila pm-fila-meta"><span class="pm-nom-txt">' + esc(f.tipo) + (nombres.indexOf(f.tipo) < 0 ? ' <small class="pm-alerta">(ya no existe ese tipo)</small>' : '') + '</span>' +
          '<span class="pm-avance ' + (logrado ? 'ok' : 'falta') + '">Hoy ' + n + '<i class="ti ti-' + (logrado ? 'circle-check' : 'circle-dashed') + '" aria-hidden="true"></i></span>' +
          '<label class="pm-num"><span>Meta</span><input class="form-input" type="number" inputmode="numeric" min="0" max="999" data-meta-t="' + i + '" data-foco="mt-' + i + '" value="' + f.meta + '" aria-label="' + esc('Meta del año de ' + f.tipo) + '"></label>' +
          (ed ? '<button class="btn-ico rojo" type="button" data-meta-quitar="' + i + '" data-foco="mt-' + i + '-b" aria-label="' + esc('Quitar la meta de ' + f.tipo) + '" title="Quitar meta"><i class="ti ti-trash" aria-hidden="true"></i></button>' : '') +
        '</div>';
      }).join('') + '</div>';
    } else html += '<p class="pm-vacio">Aún no hay metas por tipo.</p>';
    var libres = nombres.filter(function (n) { return !conMeta[n]; });
    if (ed && libres.length) {
      html += '<form class="pm-nuevo" data-form="meta" novalidate>' +
        '<div class="campo"><label class="form-label" for="pm-mt">Tipo de actividad</label><select class="form-select" id="pm-mt" data-foco="mt-nuevo-t">' +
          libres.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('') + '</select></div>' +
        '<div class="campo pm-campo-num"><label class="form-label" for="pm-mm">Meta del año</label><input class="form-input" id="pm-mm" type="number" inputmode="numeric" min="1" max="999" value="1" data-foco="mt-nuevo-m"></div>' +
        '<button class="btn btn-primary" type="submit" data-foco="mt-nuevo-b"><i class="ti ti-plus" aria-hidden="true"></i> Agregar meta</button></form>';
    }
    return html + '</section>';
  }
  function campoMeta(clave, q, valor, hoy, etiqueta) {
    var logrado = hoy >= valor;
    return '<div class="pm-qm"><label class="form-label" for="pm-' + clave + q + '">' + etiqueta + '</label>' +
      '<div class="pm-qm-in"><input class="form-input" id="pm-' + clave + q + '" type="number" inputmode="numeric" min="0" max="99" value="' + valor + '" data-meta-q="' + clave + '" data-q="' + q + '" data-foco="mq-' + clave + q + '">' +
      '<span class="pm-avance ' + (logrado ? 'ok' : 'falta') + '">Hoy ' + hoy + '<i class="ti ti-' + (logrado ? 'circle-check' : 'circle-dashed') + '" aria-hidden="true"></i></span></div></div>';
  }

  // Listas: una tarjeta por lista
  function htmlListas(ed) {
    return '<div class="pm-listas">' + ORDEN_LISTAS.map(function (k) { return htmlLista(k, ed); }).join('') + '</div>';
  }
  function opcionesColor(actual) {
    return Object.keys(C.PALETA).map(function (k) { return '<option value="' + k + '"' + (k === actual ? ' selected' : '') + '>' + C.PALETA[k] + '</option>'; }).join('');
  }
  function opcionesIcono(actual) {
    return Object.keys(C.ICONOS).map(function (k) { return '<option value="' + k + '"' + (k === actual ? ' selected' : '') + '>' + C.ICONOS[k] + '</option>'; }).join('');
  }
  function htmlLista(k, ed) {
    var cfg = LISTAS[k], lista = datos().listas[k];
    var html = '<section class="pm-card pm-lista pm-lista-' + k + (k === 'lineas' ? ' ancha' : '') + '" aria-labelledby="pm-h-' + k + '"><h3 id="pm-h-' + k + '">' + cfg.titulo + '</h3>' +
      '<p class="pm-nota">' + cfg.ayuda + ' Si cambias un nombre, se actualiza en todas las actividades.</p>';
    lista.forEach(function (x, i) {
      var nombre = nombreDe(x), n = usosLista(k, nombre), nt = k === 'lineas' ? tiposDeLinea(nombre) : 0, base = 'l-' + k + '-' + i;
      var usos = n ? plural(n, 'actividad', 'actividades') : 'Sin uso';
      if (k === 'lineas' && nt) usos += ', ' + plural(nt, 'tipo', 'tipos');
      html += '<div class="pm-fila' + (cfg.color ? ' c-' + x.color : '') + '">' +
        (cfg.color ? '<span class="lt-punto" aria-hidden="true"></span>' : cfg.icono ? '<i class="ti ti-' + x.icono + ' pm-ico" aria-hidden="true"></i>' : '') +
        '<label class="sr" for="pm-' + base + '">Nombre</label>' +
        '<input class="form-input pm-nom" id="pm-' + base + '" data-l-nombre="' + i + '" data-ls="' + k + '" data-foco="' + base + '-n" value="' + esc(nombre) + '" maxlength="120" autocomplete="off">' +
        (cfg.color ? '<label class="sr" for="pm-' + base + '-c">Color de ' + esc(nombre) + '</label><select class="form-select pm-sel pm-sel-c" id="pm-' + base + '-c" data-l-color="' + i + '" data-ls="' + k + '" data-foco="' + base + '-c">' + opcionesColor(x.color) + '</select>' : '') +
        (cfg.icono ? '<label class="sr" for="pm-' + base + '-i">Ícono de ' + esc(nombre) + '</label><select class="form-select pm-sel pm-sel-c" id="pm-' + base + '-i" data-l-icono="' + i + '" data-ls="' + k + '" data-foco="' + base + '-i">' + opcionesIcono(x.icono) + '</select>' : '') +
        (k === 'lineas' ? '<label class="check pm-check"><input type="checkbox" data-l-metas="' + i + '" data-ls="lineas" data-foco="' + base + '-m"' + (x.metas ? ' checked' : '') + '> Cuenta en metas</label>' : '') +
        '<span class="pm-usos">' + usos + '</span>' +
        (ed ? '<span class="pm-acc">' +
          '<button class="btn-ico" type="button" data-l-subir="' + i + '" data-ls="' + k + '" data-foco="' + base + '-sub" aria-label="Subir ' + esc(nombre) + '" title="Subir"' + (i === 0 ? ' disabled' : '') + '><i class="ti ti-chevron-up" aria-hidden="true"></i></button>' +
          '<button class="btn-ico" type="button" data-l-bajar="' + i + '" data-ls="' + k + '" data-foco="' + base + '-baj" aria-label="Bajar ' + esc(nombre) + '" title="Bajar"' + (i === lista.length - 1 ? ' disabled' : '') + '><i class="ti ti-chevron-down" aria-hidden="true"></i></button>' +
          '<button class="btn-ico rojo" type="button" data-l-borrar="' + i + '" data-ls="' + k + '" data-foco="' + base + '-b" aria-label="Borrar ' + esc(nombre) + '" title="Borrar"><i class="ti ti-trash" aria-hidden="true"></i></button></span>' : '') +
      '</div>';
    });
    if (!lista.length) html += '<p class="pm-vacio">Lista vacía.</p>';
    if (ed) {
      html += '<form class="pm-nuevo pm-nuevo-lista" data-form="lista" data-ls="' + k + '" novalidate>' +
        '<label class="sr" for="pm-n-' + k + '">Nueva opción de ' + cfg.titulo.toLowerCase() + '</label>' +
        '<input class="form-input" id="pm-n-' + k + '" maxlength="120" placeholder="' + cfg.nueva + '" autocomplete="off" data-foco="l-' + k + '-nuevo-n">' +
        '<button class="btn btn-line btn-sm" type="submit" data-foco="l-' + k + '-nuevo-b"><i class="ti ti-plus" aria-hidden="true"></i> Agregar</button></form>';
    }
    return html + '</section>';
  }

  // ── Acciones: tipos ──────────────────────────────────────────────────
  function existeTipo(nombre, linea, excepto) {
    var n = C.normal(nombre);
    return datos().listas.tipos.some(function (t, i) { return i !== excepto && t.linea === linea && C.normal(t.nombre) === n; });
  }
  function agregarTipo(form) {
    var inN = C.$('#pm-tn', form), linea = C.$('#pm-tl', form).value, nombre = limpio(inN.value);
    S().paramLinea = linea;
    if (!nombre) { error('Escribe el nombre del tipo de actividad.', inN); return; }
    if (!C.lineaDe(linea)) { error('Elige una línea.'); return; }
    if (existeTipo(nombre, linea)) { error('Ya existe «' + nombre + '» en ' + linea + '.', inN); return; }
    if (cambiar('Crea el tipo «' + nombre + '» en ' + linea, function (d) { d.listas.tipos.push({ nombre: nombre, linea: linea }); })) {
      ok('Se agregó «' + nombre + '» en ' + linea + '.');
      setTimeout(function () { var x = C.$('#pm-tn'); if (x) x.focus(); }, 20);
    }
  }
  // Cambia el nombre o la línea de un tipo y de todas sus actividades
  function editarTipo(i, campo, valor, input) {
    var d = datos(), t = d.listas.tipos[i];
    if (!t) return;
    var nombre = campo === 'nombre' ? limpio(valor) : t.nombre, linea = campo === 'linea' ? valor : t.linea;
    if (nombre === t.nombre && linea === t.linea) { if (input && input.tagName === 'INPUT') input.value = t.nombre; return; }
    if (!nombre) { error('El nombre del tipo no puede quedar vacío.', input); return; }
    if (!C.lineaDe(linea)) return;
    if (existeTipo(nombre, linea, i)) {
      if (input && input.tagName === 'SELECT') input.value = t.linea;
      error('Ya existe «' + nombre + '» en ' + linea + '. Usa otro nombre o borra uno de los dos.', input && input.tagName === 'INPUT' ? input : null);
      return;
    }
    var viejo = { nombre: t.nombre, linea: t.linea }, n = usosTipo(t);
    var etiqueta = campo === 'nombre' ? 'Cambia el nombre del tipo «' + viejo.nombre + '» a «' + nombre + '»' : 'Pasa el tipo «' + nombre + '» a la línea ' + linea;
    var hubo = cambiar(etiqueta, function (dd) {
      var x = dd.listas.tipos[i];
      x.nombre = nombre;
      x.linea = linea;
      dd.actividades.forEach(function (a) { if (a.tipo === viejo.nombre && a.linea === viejo.linea) { a.tipo = nombre; a.linea = linea; } });
      // La meta del año va por nombre: se renombra si ningún otro tipo conserva el nombre anterior
      if (nombre !== viejo.nombre && !dd.listas.tipos.some(function (y) { return y.nombre === viejo.nombre; })) {
        var yaTiene = dd.metas.financiamiento.some(function (f) { return f.tipo === nombre; });
        dd.metas.financiamiento = dd.metas.financiamiento.filter(function (f) { return !(yaTiene && f.tipo === viejo.nombre); });
        dd.metas.financiamiento.forEach(function (f) { if (f.tipo === viejo.nombre) f.tipo = nombre; });
      }
    });
    if (!hubo) return;
    if (campo === 'nombre') ok('Se cambió el nombre' + (n ? ' en ' + plural(n, 'actividad', 'actividades') : '') + '.');
    else ok('«' + nombre + '» ahora es de ' + linea + '.' + (n ? ' Se ' + (n === 1 ? 'movió 1 actividad' : 'movieron ' + n + ' actividades') + '.' : ''));
  }
  function moverTipo(i, paso) {
    var lista = datos().listas.tipos, t = lista[i];
    if (!t) return;
    var j = i + paso;
    while (j >= 0 && j < lista.length && lista[j].linea !== t.linea) j += paso;
    if (j < 0 || j >= lista.length) return;
    cambiar('Ordena los tipos de ' + t.linea, function (d) { var x = d.listas.tipos[i]; d.listas.tipos[i] = d.listas.tipos[j]; d.listas.tipos[j] = x; });
    enfocarLuego('[data-foco="t-' + j + '-' + (paso < 0 ? 'sub' : 'baj') + '"]', '[data-foco="t-' + j + '-n"]');
  }
  function borrarTipo(i) {
    var d = datos(), t = d.listas.tipos[i];
    if (!t) return;
    var n = usosTipo(t), quedaNombre = d.listas.tipos.some(function (y, k) { return k !== i && y.nombre === t.nombre; });
    var tieneMeta = !quedaNombre && d.metas.financiamiento.some(function (f) { return f.tipo === t.nombre; });
    function aplicar(destino) {
      var hubo = cambiar('Borra el tipo «' + t.nombre + '» de ' + t.linea, function (dd) {
        dd.listas.tipos = dd.listas.tipos.filter(function (y) { return !(y.nombre === t.nombre && y.linea === t.linea); });
        dd.actividades.forEach(function (a) {
          if (a.tipo !== t.nombre || a.linea !== t.linea) return;
          a.tipo = destino ? destino.nombre : '';
          if (destino) a.linea = destino.linea;
        });
        if (tieneMeta) dd.metas.financiamiento = dd.metas.financiamiento.filter(function (f) { return f.tipo !== t.nombre; });
      });
      if (hubo) ok('Se borró «' + t.nombre + '».' + (n ? ' Sus actividades quedaron ' + (destino ? 'como «' + destino.nombre + '»' : 'sin tipo') + '.' : '') + (tieneMeta ? ' También se quitó su meta del año.' : ''));
    }
    if (!n) {
      C.confirmar({ titulo: 'Borrar tipo', texto: 'Se borrará «' + t.nombre + '» de ' + t.linea + '.' + (tieneMeta ? ' También se quitará su meta del año.' : '') + ' Puedes deshacerlo.', si: 'Borrar', peligro: true })
        .then(function (si) { if (si) aplicar(null); });
      return;
    }
    var m = C.modal({
      titulo: 'Borrar «' + t.nombre + '»', chico: true,
      html: '<p class="p-sub">Lo usan <strong>' + plural(n, 'actividad', 'actividades') + '</strong>. Elige qué tipo les pones antes de borrarlo.' +
        (tieneMeta ? ' También se quitará su meta del año.' : '') + '</p>' +
        '<div class="campo"><label class="form-label" for="pm-reasignar">Nuevo tipo</label><select class="form-select" id="pm-reasignar">' +
        C.vistas.opcionesTipo('', '', 'Sin tipo (se quedan en ' + t.linea + ')').replace('value="t' + i + '"', 'value="t' + i + '" disabled') + '</select></div>',
      pie: '<button class="btn btn-line" type="button" data-no>Cancelar</button><button class="btn btn-rojo" type="button" data-si>Borrar y cambiar</button>'
    });
    m.$('[data-no]').addEventListener('click', function () { m.cerrar(); });
    m.$('[data-si]').addEventListener('click', function () {
      var v = m.$('#pm-reasignar').value, destino = v ? C.vistas.leerTipo(v) : null;
      if (v && (!destino || v === 't' + i)) { C.toast('Elige otro tipo.', 'error'); return; }
      m.cerrar(true);
      aplicar(destino ? { nombre: destino.nombre, linea: destino.linea } : null);
    });
  }

  // ── Acciones: metas ──────────────────────────────────────────────────
  function cambiarMetaQ(input) {
    var clave = input.getAttribute('data-meta-q'), q = +input.getAttribute('data-q'), v = parseInt(input.value, 10);
    if (isNaN(v) || v < 0 || v > 99) { error('La meta debe ser un número de 0 a 99.', input); return; }
    var nombre = clave === 'presenciales' ? 'presenciales' : 'virtuales';
    if (cambiar('Cambia la meta de ' + nombre + ' del Q' + q + ' a ' + v, function (d) { d.metas[clave][q - 1] = v; })) ok('Meta del Q' + q + ' guardada.');
  }
  function cambiarMetaTipo(input) {
    var i = +input.getAttribute('data-meta-t'), f = datos().metas.financiamiento[i], v = parseInt(input.value, 10);
    if (!f) return;
    if (isNaN(v) || v < 1 || v > 999) { error('La meta debe ser un número de 1 a 999. Para quitarla, usa el botón de borrar.', input); return; }
    if (cambiar('Cambia la meta de «' + f.tipo + '» a ' + v, function (d) { d.metas.financiamiento[i].meta = v; })) ok('Meta de «' + f.tipo + '» guardada.');
  }
  function agregarMeta(form) {
    var tipo = C.$('#pm-mt', form).value, inM = C.$('#pm-mm', form), v = parseInt(inM.value, 10);
    if (!tipo) return;
    if (isNaN(v) || v < 1 || v > 999) { error('La meta debe ser un número de 1 a 999.', inM); return; }
    if (datos().metas.financiamiento.some(function (f) { return f.tipo === tipo; })) { error('Ese tipo ya tiene meta. Cambia su número arriba.'); return; }
    if (cambiar('Agrega la meta de «' + tipo + '»', function (d) { d.metas.financiamiento.push({ tipo: tipo, meta: v }); })) ok('Meta de «' + tipo + '» agregada.');
  }
  function quitarMeta(i) {
    var f = datos().metas.financiamiento[i];
    if (!f) return;
    if (cambiar('Quita la meta de «' + f.tipo + '»', function (d) { d.metas.financiamiento.splice(i, 1); })) ok('Se quitó la meta de «' + f.tipo + '».');
  }

  // ── Acciones: listas ─────────────────────────────────────────────────
  function renombrarLista(k, i, valor, input) {
    var cfg = LISTAS[k], lista = datos().listas[k], x = lista[i];
    if (x === undefined) return;
    var viejo = nombreDe(x), nuevo = limpio(valor);
    if (nuevo === viejo) { input.value = viejo; return; }
    if (!nuevo) { error('El nombre no puede quedar vacío.', input); return; }
    if (lista.some(function (y, j) { return j !== i && C.normal(nombreDe(y)) === C.normal(nuevo); })) { error('Ya existe «' + nuevo + '» en ' + cfg.titulo + '.', input); return; }
    var n = usosLista(k, viejo);
    var hubo = cambiar('Cambia ' + cfg.uno + ' «' + viejo + '» a «' + nuevo + '»', function (d) {
      var L = d.listas[k];
      if (typeof L[i] === 'string') L[i] = nuevo; else L[i].nombre = nuevo;
      d.actividades.forEach(function (a) { if (a[cfg.campo] === viejo) a[cfg.campo] = nuevo; });
      if (k === 'lineas') d.listas.tipos.forEach(function (t) { if (t.linea === viejo) t.linea = nuevo; });
    });
    if (!hubo) return;
    var f = S().filtros;
    if (k === 'lineas' && f.lineas[viejo]) { delete f.lineas[viejo]; f.lineas[nuevo] = true; }
    if (k === 'modalidades' && f.modalidad === viejo) f.modalidad = nuevo;
    if (k === 'estados' && f.estado === viejo) f.estado = nuevo;
    ok('Se cambió el nombre' + (n ? ' en ' + plural(n, 'actividad', 'actividades') : '') + '.');
  }
  function propiedadLista(k, i, prop, valor) {
    var x = datos().listas[k][i];
    if (!x || typeof x !== 'object') return;
    var etiqueta = prop === 'metas' ? (valor ? 'Suma «' + x.nombre + '» a las metas' : 'Quita «' + x.nombre + '» de las metas')
      : 'Cambia ' + (prop === 'color' ? 'el color' : 'el ícono') + ' de «' + x.nombre + '»';
    if (cambiar(etiqueta, function (d) { d.listas[k][i][prop] = valor; }) && prop === 'metas') {
      ok(valor ? 'Las actividades de ' + x.nombre + ' ahora cuentan en las metas.' : 'Las actividades de ' + x.nombre + ' ya no cuentan en las metas.');
    }
  }
  function moverLista(k, i, paso) {
    var lista = datos().listas[k], j = i + paso;
    if (j < 0 || j >= lista.length) return;
    cambiar('Ordena ' + LISTAS[k].titulo.toLowerCase(), function (d) { var L = d.listas[k], x = L[i]; L[i] = L[j]; L[j] = x; });
    enfocarLuego('[data-foco="l-' + k + '-' + j + '-' + (paso < 0 ? 'sub' : 'baj') + '"]', '[data-foco="l-' + k + '-' + j + '-n"]');
  }
  function agregarLista(form) {
    var k = form.getAttribute('data-ls'), cfg = LISTAS[k], input = C.$('input', form), nombre = limpio(input.value), lista = datos().listas[k];
    if (!nombre) { error('Escribe un nombre.', input); return; }
    if (lista.some(function (y) { return C.normal(nombreDe(y)) === C.normal(nombre); })) { error('Ya existe «' + nombre + '» en ' + cfg.titulo + '.', input); return; }
    var nuevo = nombre;
    if (k === 'lineas') {
      // Propone un color que aún no se use
      var usados = lista.map(function (l) { return l.color; }), color = Object.keys(C.PALETA).filter(function (c) { return usados.indexOf(c) < 0; })[0] || 'gris';
      nuevo = { nombre: nombre, color: color, metas: false };
    } else if (k === 'modalidades') nuevo = { nombre: nombre, icono: 'point' };
    else if (k === 'estados') nuevo = { nombre: nombre, color: 'gris' };
    if (cambiar('Agrega ' + cfg.uno + ' «' + nombre + '»', function (d) { d.listas[k].push(nuevo); })) {
      ok('Se agregó «' + nombre + '».');
      setTimeout(function () { var x = C.$('#pm-n-' + k); if (x) x.focus(); }, 20);
    }
  }
  function borrarLista(k, i) {
    var cfg = LISTAS[k], d = datos(), lista = d.listas[k], x = lista[i];
    if (x === undefined) return;
    var nombre = nombreDe(x), n = usosLista(k, nombre), nt = k === 'lineas' ? tiposDeLinea(nombre) : 0;
    if (cfg.obligatoria && lista.length <= 1) { C.toast('Debe quedar al menos una opción en ' + cfg.titulo + '.', 'error'); return; }
    function aplicar(destino) {
      var hubo = cambiar('Borra ' + cfg.uno + ' «' + nombre + '»', function (dd) {
        dd.listas[k] = dd.listas[k].filter(function (y) { return nombreDe(y) !== nombre; });
        dd.actividades.forEach(function (a) { if (a[cfg.campo] === nombre) a[cfg.campo] = destino || ''; });
        if (k === 'lineas') {
          // Sus tipos pasan a la otra línea; si allá ya existe uno igual, se juntan
          dd.listas.tipos = dd.listas.tipos.filter(function (t) {
            if (t.linea !== nombre) return true;
            if (dd.listas.tipos.some(function (y) { return y.linea === destino && y.nombre === t.nombre; })) return false;
            t.linea = destino;
            return true;
          });
        }
      });
      if (!hubo) return;
      var f = S().filtros;
      if (k === 'lineas') delete f.lineas[nombre];
      if (k === 'modalidades' && f.modalidad === nombre) f.modalidad = '';
      if (k === 'estados' && f.estado === nombre) f.estado = '';
      ok('Se borró «' + nombre + '».' + (n || nt ? (destino ? ' Lo que la usaba pasó a «' + destino + '».' : ' Sus actividades quedaron sin ' + cfg.uno + '.') : ''));
    }
    if (!n && !nt) {
      C.confirmar({ titulo: 'Borrar ' + cfg.uno, texto: 'Se borrará «' + nombre + '». Puedes deshacerlo.', si: 'Borrar', peligro: true }).then(function (si) { if (si) aplicar(''); });
      return;
    }
    var otros = lista.map(nombreDe).filter(function (y) { return y !== nombre; });
    var que = [n ? plural(n, 'actividad', 'actividades') : '', nt ? plural(nt, 'tipo', 'tipos') : ''].filter(Boolean).join(' y ');
    var m = C.modal({
      titulo: 'Borrar «' + nombre + '»', chico: true,
      html: '<p class="p-sub">La usan <strong>' + que + '</strong>. Elige a qué ' + cfg.uno + ' pasan antes de borrarla.</p>' +
        '<div class="campo"><label class="form-label" for="pm-reasignar-l">Pasan a</label><select class="form-select" id="pm-reasignar-l">' +
        (cfg.obligatoria ? '' : '<option value="">Dejar sin ' + esc(cfg.uno) + '</option>') +
        otros.map(function (y) { return '<option value="' + esc(y) + '">' + esc(y) + '</option>'; }).join('') + '</select></div>',
      pie: '<button class="btn btn-line" type="button" data-no>Cancelar</button><button class="btn btn-rojo" type="button" data-si>Borrar y cambiar</button>'
    });
    m.$('[data-no]').addEventListener('click', function () { m.cerrar(); });
    m.$('[data-si]').addEventListener('click', function () {
      var destino = m.$('#pm-reasignar-l').value;
      if (cfg.obligatoria && !destino) return;
      m.cerrar(true);
      aplicar(destino);
    });
  }

  function enfocarLuego(sel, alterno) {
    setTimeout(function () {
      var el = C.$(sel);
      if (!el || el.disabled) el = C.$(alterno);
      if (el) el.focus({ preventScroll: true });
    }, 30);
  }

  // ── Eventos (una sola vez, sobre el contenedor que no cambia) ────────
  P.enlazar = function (cont) {
    cont.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      var v;
      if ((v = b.getAttribute('data-psec'))) { S().paramSec = v; C.app.guardarPreferencias(); C.app.pintar(); enfocarLuego('[data-foco="psec-' + v + '"]'); return; }
      if (!C.app.puedeEditar()) return;
      if ((v = b.getAttribute('data-t-subir')) !== null) moverTipo(+v, -1);
      else if ((v = b.getAttribute('data-t-bajar')) !== null) moverTipo(+v, 1);
      else if ((v = b.getAttribute('data-t-borrar')) !== null) borrarTipo(+v);
      else if ((v = b.getAttribute('data-meta-quitar')) !== null) quitarMeta(+v);
      else if ((v = b.getAttribute('data-l-subir')) !== null) moverLista(b.getAttribute('data-ls'), +v, -1);
      else if ((v = b.getAttribute('data-l-bajar')) !== null) moverLista(b.getAttribute('data-ls'), +v, 1);
      else if ((v = b.getAttribute('data-l-borrar')) !== null) borrarLista(b.getAttribute('data-ls'), +v);
    });
    cont.addEventListener('change', function (e) {
      var t = e.target, v;
      if (!C.app.puedeEditar()) return;
      if ((v = t.getAttribute('data-t-nombre')) !== null) editarTipo(+v, 'nombre', t.value, t);
      else if ((v = t.getAttribute('data-t-linea')) !== null) editarTipo(+v, 'linea', t.value, t);
      else if (t.hasAttribute('data-meta-q')) cambiarMetaQ(t);
      else if (t.hasAttribute('data-meta-t')) cambiarMetaTipo(t);
      else if ((v = t.getAttribute('data-l-nombre')) !== null) renombrarLista(t.getAttribute('data-ls'), +v, t.value, t);
      else if ((v = t.getAttribute('data-l-color')) !== null) propiedadLista(t.getAttribute('data-ls'), +v, 'color', t.value);
      else if ((v = t.getAttribute('data-l-icono')) !== null) propiedadLista(t.getAttribute('data-ls'), +v, 'icono', t.value);
      else if ((v = t.getAttribute('data-l-metas')) !== null) propiedadLista('lineas', +v, 'metas', t.checked);
      else if (t.id === 'pm-tl') S().paramLinea = t.value;
    });
    cont.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!C.app.puedeEditar()) return;
      var f = e.target, tipo = f.getAttribute('data-form');
      if (tipo === 'tipo') agregarTipo(f);
      else if (tipo === 'meta') agregarMeta(f);
      else if (tipo === 'lista') agregarLista(f);
    });
    cont.addEventListener('input', function (e) { e.target.classList.remove('invalido'); });
    cont.addEventListener('keydown', function (e) {
      var t = e.target;
      // Escape deshace lo que escribiste en el campo antes de guardarlo
      if (e.key === 'Escape' && t.tagName === 'INPUT' && t.value !== t.defaultValue && !t.closest('form')) {
        t.value = t.defaultValue;
        t.classList.remove('invalido');
        e.stopPropagation();
      }
      // Flechas entre las secciones
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && t.hasAttribute('data-psec')) {
        e.preventDefault();
        var orden = SECCIONES.map(function (s) { return s[0]; }), i = orden.indexOf(t.getAttribute('data-psec'));
        var sig = orden[(i + (e.key === 'ArrowRight' ? 1 : orden.length - 1)) % orden.length];
        S().paramSec = sig;
        C.app.guardarPreferencias();
        C.app.pintar();
        enfocarLuego('[data-foco="psec-' + sig + '"]');
      }
    });
  };
  P.SECCIONES = SECCIONES;
})(window.RCRM = window.RCRM || {});
