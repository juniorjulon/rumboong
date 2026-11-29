/* ================================================================
   RUMBO — main.js
   ================================================================ */

/* --- Pantalla de carga (cohete) ---
   Se retira cuando la página termina de cargar, con un mínimo visible para que
   no parpadee y un tope duro para que nunca retenga al usuario.
   RUMBO_CARGA.listo(cb) permite encadenar lo que deba ocurrir después. */
var RUMBO_CARGA = (function () {
  var MIN_MS = 900;    /* tiempo mínimo en pantalla */
  var MAX_MS = 3500;   /* tope absoluto: pase lo que pase, se retira */

  var loader    = document.getElementById('rumboLoader');
  var inicio    = Date.now();
  var terminado = false;
  var pendientes = [];

  function terminar() {
    if (terminado) return;
    terminado = true;
    document.documentElement.classList.remove('is-loading');
    if (loader) {
      loader.classList.add('is-done');
      /* Tras el desvanecido (0,55 s) se quita del todo: si solo quedara oculta,
         sus animaciones (estrellas, cohete, llama, barra) seguirían corriendo
         y harían lento el scroll de toda la página. */
      setTimeout(function () { loader.style.display = 'none'; }, 600);
    }
    while (pendientes.length) { pendientes.shift()(); }
  }

  /* Espera a que se cumpla el mínimo antes de retirar */
  function terminarConMinimo() {
    var falta = MIN_MS - (Date.now() - inicio);
    if (falta > 0) setTimeout(terminar, falta);
    else terminar();
  }

  setTimeout(terminar, MAX_MS);

  if (document.readyState === 'complete') terminarConMinimo();
  else window.addEventListener('load', terminarConMinimo);

  return {
    listo: function (cb) {
      if (terminado) cb();
      else pendientes.push(cb);
    }
  };
})();

/* --- Banner de anuncio (Charla) --- */
(function () {
  var closeBtn = document.getElementById('bannerClose');
  if (!closeBtn) return;

  if (sessionStorage.getItem('bannerClosed') === '1') {
    document.body.classList.add('banner-hidden');
  }

  closeBtn.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();
    document.body.classList.add('banner-hidden');
    sessionStorage.setItem('bannerClosed', '1');
  });
})();

/* --- Toggle QR donación --- */
function toggleQR(btn) {
  var panel = btn.nextElementSibling;
  var label = btn.querySelector('.btn-yape-label');
  var isOpen = panel.classList.contains('open');
  panel.classList.toggle('open', !isOpen);
  if (label) label.textContent = isOpen ? 'Yape / Plin' : 'Cerrar';
}

/* --- Año automático --- */
document.getElementById('year').textContent = new Date().getFullYear();

/* --- Navbar scroll --- */
var navbar = document.getElementById('navbar');
window.addEventListener('scroll', function () {
  navbar.classList.toggle('scrolled', window.scrollY > 50);
});

/* --- Menú móvil --- */
var navToggle  = document.getElementById('navToggle');
var mobileMenu = document.getElementById('mobileMenu');
navToggle.addEventListener('click', function () {
  mobileMenu.classList.toggle('open');
  navToggle.textContent = mobileMenu.classList.contains('open') ? '✕' : '☰';
});
mobileMenu.querySelectorAll('a').forEach(function (a) {
  a.addEventListener('click', function () {
    mobileMenu.classList.remove('open');
    navToggle.textContent = '☰';
  });
});

/* --- FAQ: tabs con nuevo diseño --- */
(function () {
  var tabs = document.querySelectorAll('#faqTabs .faq-tab');
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      var group = tab.dataset.group;
      document.querySelectorAll('.faq-group').forEach(function (g) {
        g.classList.toggle('active', g.dataset.group === group);
      });
    });
  });
})();

/* --- Niveles: reveal-on-scroll y dots --- */
(function () {
  /* Reveal .in en niv-section y pil-section */
  if ('IntersectionObserver' in window) {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
      });
    }, { threshold: 0.15 });
    document.querySelectorAll('.niv-section, .pil-section').forEach(function (s) { revealIO.observe(s); });
  } else {
    document.querySelectorAll('.niv-section, .pil-section').forEach(function (s) { s.classList.add('in'); });
  }

  /* Dots scroll-sync del carrusel móvil de niveles */
  var track = document.getElementById('nivTrack');
  var dots  = document.querySelectorAll('#nivDots .niv-dot');
  if (!track || !dots.length) return;
  var raf = 0;
  track.addEventListener('scroll', function () {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var cards = track.querySelectorAll('.niv-card');
      var center = track.getBoundingClientRect().left + track.getBoundingClientRect().width / 2;
      var best = 0, bestDist = Infinity;
      cards.forEach(function (c, i) {
        var r = c.getBoundingClientRect();
        var d = Math.abs(r.left + r.width / 2 - center);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      dots.forEach(function (d, i) { d.classList.toggle('on', i === best); });
    });
  }, { passive: true });
  dots.forEach(function (d) {
    d.addEventListener('click', function () {
      var i = +d.dataset.i;
      var card = track.querySelectorAll('.niv-card')[i];
      if (card) { track.scrollTo({ left: card.offsetLeft - (track.clientWidth - card.clientWidth) / 2, behavior: 'smooth' }); }
    });
  });
})();

/* --- Flecha del hero: solo rebota mientras el hero se ve ---
   Una animación infinita fuera de pantalla sigue gastando trabajo en cada cuadro. */
(function () {
  var hero   = document.querySelector('.hero');
  var flecha = document.querySelector('.hero-scroll-arrow');
  if (!hero || !flecha || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (entries) {
    flecha.style.animationPlayState = entries[entries.length - 1].isIntersecting ? 'running' : 'paused';
  }).observe(hero);
})();

/* --- Protección fotos de equipo (clic derecho y arrastre) --- */
document.querySelectorAll('.team-avatar').forEach(function (el) {
  el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  el.addEventListener('dragstart',   function (e) { e.preventDefault(); });
});

/* --- Mini-carruseles de fotos dentro de cada tarjeta de actividad ---
   Detecta automáticamente cuántas fotos hay en cada .mini-photos.
   Si hay solo 1 foto, no hace nada. Si hay 2 o más, crea los dots.
*/
var miniCarousels = [];
var autoplayTimer  = null;
var AUTOPLAY_MS    = 3000;
var prefersReducedMotion = window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function initMiniCarousels() {
  document.querySelectorAll('.mini-photos').forEach(function (container) {
    var imgs = Array.prototype.slice.call(container.querySelectorAll('img'));
    if (imgs.length < 2) return;

    var track = document.createElement('div');
    track.className = 'mini-track';
    imgs.forEach(function (img) { track.appendChild(img); });
    container.appendChild(track);

    var dotsWrap = document.createElement('div');
    dotsWrap.className = 'mini-dots';

    var mc = { track: track, dots: dotsWrap, index: 0, total: imgs.length };
    miniCarousels.push(mc);

    imgs.forEach(function (_, i) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'mini-dot' + (i === 0 ? ' active' : '');
      dot.setAttribute('aria-label', 'Foto ' + (i + 1));
      dot.setAttribute('aria-current', i === 0 ? 'true' : 'false');
      dot.addEventListener('click', (function (idx) {
        return function () { goMiniSlide(mc, idx); };
      })(i));
      dotsWrap.appendChild(dot);
    });
    container.appendChild(dotsWrap);
  });
}

function goMiniSlide(mc, index) {
  mc.index = index;
  mc.track.style.transform = 'translateX(-' + (100 * index) + '%)';
  Array.prototype.forEach.call(mc.dots.children, function (d, i) {
    d.classList.toggle('active', i === index);
    d.setAttribute('aria-current', i === index ? 'true' : 'false');
  });
}

function tickAutoplay() {
  miniCarousels.forEach(function (mc) {
    goMiniSlide(mc, (mc.index + 1) % mc.total);
  });
}

function startMiniAutoplay() {
  if (autoplayTimer || !miniCarousels.length || prefersReducedMotion) return;
  autoplayTimer = setInterval(tickAutoplay, AUTOPLAY_MS);
}

function stopMiniAutoplay() {
  if (!autoplayTimer) return;
  clearInterval(autoplayTimer);
  autoplayTimer = null;
}

initMiniCarousels();

/* Leer configuración de auto-avance desde el atributo data-autoplay de la sección.
   Solo avanza mientras la sección está en pantalla y sin el mouse o el foco encima:
   fuera de pantalla no gasta trabajo del navegador mientras la persona hace scroll. */
var actSection = document.getElementById('actividades');
if (actSection && actSection.dataset.autoplay === 'true' && !prefersReducedMotion) {
  AUTOPLAY_MS   = parseInt(actSection.dataset.autoplayMs, 10) || 3000;
  var actEnPantalla = !('IntersectionObserver' in window);
  var actEnPausa    = false;
  var actualizarMini = function () {
    if (actEnPantalla && !actEnPausa) startMiniAutoplay();
    else stopMiniAutoplay();
  };
  var pausarMini   = function () { actEnPausa = true;  actualizarMini(); };
  var reanudarMini = function () { actEnPausa = false; actualizarMini(); };
  if (!actEnPantalla) {
    new IntersectionObserver(function (entries) {
      actEnPantalla = entries[entries.length - 1].isIntersecting;
      actualizarMini();
    }).observe(actSection);
  }
  actualizarMini();
  actSection.addEventListener('mouseenter', pausarMini);
  actSection.addEventListener('mouseleave', reanudarMini);
  actSection.addEventListener('focusin', pausarMini);
  actSection.addEventListener('focusout', reanudarMini);
}

/* --- Carruseles ---
   Los botones ‹ › están en .carousel-section-inner (fuera del overflow).
   updateButtons oculta el botón cuando no hay más slides en esa dirección.
*/
var carousels = {};

function initCarousel(name, trackId, outerId) {
  var track   = document.getElementById(trackId);
  var outer   = document.getElementById(outerId);
  if (!track || !outer) return;
  var btnPrev = outer.querySelector('.prev');
  var btnNext = outer.querySelector('.next');

  /* Un solo slide: centrar y ocultar botones */
  if (track.children.length === 1) {
    track.classList.add('single');
    if (btnPrev) btnPrev.style.display = 'none';
    if (btnNext) btnNext.style.display = 'none';
  }

  carousels[name] = { track: track, btnPrev: btnPrev, btnNext: btnNext, index: 0 };
  syncSlideWidths(name);
  applyCentering(name);
  updateButtons(name);
}

function applyCentering(name) {
  var c = carousels[name];
  if (!c || c.track.classList.contains('single')) return;
  var few = c.track.children.length <= getVisible(name);
  c.track.classList.toggle('carousel-centered', few);
  if (c.btnPrev) c.btnPrev.style.display = few ? 'none' : '';
  if (c.btnNext) c.btnNext.style.display = few ? 'none' : '';
}

function getVisible(name) {
  if (name === 'activities') {
    var wrapper = document.querySelector('#act-outer .carousel-wrapper');
    var w = wrapper ? wrapper.offsetWidth : window.innerWidth;
    /* muestra 3 si hay ≥280px por tarjeta, 2 si ≥200px, si no 1 */
    return Math.max(1, Math.min(3, Math.floor(w / 280)));
  }
  var w = window.innerWidth;
  return w <= 600 ? 1 : w <= 992 ? 2 : 4;
}

function syncSlideWidths(name) {
  var c = carousels[name];
  if (!c || c.track.classList.contains('single')) return;
  var visible = getVisible(name);
  var pct = (100 / visible).toFixed(6) + '%';
  Array.prototype.forEach.call(c.track.children, function (slide) {
    slide.style.flexBasis = pct;
  });
}

function updateButtons(name) {
  var c = carousels[name];
  if (!c) return;
  var maxIndex = Math.max(0, c.track.children.length - getVisible(name));
  var atStart = c.index <= 0;
  var atEnd = c.index >= maxIndex;
  if (c.btnPrev) {
    c.btnPrev.classList.toggle('btn-hidden', atStart);
    c.btnPrev.disabled = atStart;
  }
  if (c.btnNext) {
    c.btnNext.classList.toggle('btn-hidden', atEnd);
    c.btnNext.disabled = atEnd;
  }
}

function slideCarousel(name, dir) {
  var c = carousels[name];
  if (!c || c.track.classList.contains('single')) return;
  var slides     = c.track.children.length;
  var visible    = getVisible(name);
  var maxIndex   = Math.max(0, slides - visible);
  c.index = Math.min(Math.max(c.index + dir, 0), maxIndex);
  var slideWidth = c.track.parentElement.offsetWidth / visible;
  c.track.style.transform = 'translateX(-' + slideWidth * c.index + 'px)';
  updateButtons(name);
}

function addSwipe(name) {
  var c = carousels[name];
  if (!c) return;
  var wrapper = c.track.parentElement;
  var startX = 0, startY = 0;
  var isDragging = false;

  wrapper.addEventListener('touchstart', function (e) {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    isDragging = true;
  }, { passive: true });

  wrapper.addEventListener('touchend', function (e) {
    if (!isDragging) return;
    isDragging = false;
    var diffX = startX - e.changedTouches[0].clientX;
    var diffY = startY - e.changedTouches[0].clientY;
    /* ignorar si el movimiento es principalmente vertical (scroll de página) */
    if (Math.abs(diffX) < Math.abs(diffY)) return;
    if (diffX > 40)       slideCarousel(name,  1);
    else if (diffX < -40) slideCarousel(name, -1);
  }, { passive: true });

  wrapper.addEventListener('touchcancel', function () {
    isDragging = false;
  }, { passive: true });
}

initCarousel('activities', 'activities-track', 'act-outer');
addSwipe('activities');
initCarousel('team',       'team-track',       'team-outer');
addSwipe('team');

/* En el celular, la barra del navegador aparece y se esconde al hacer scroll y eso
   dispara 'resize' con solo el alto cambiado. Los carruseles solo dependen del ancho:
   si no cambió, no se recalcula nada (y no vuelven al inicio mientras la persona baja). */
var anchoCarruseles = window.innerWidth;
window.addEventListener('resize', function () {
  if (window.innerWidth === anchoCarruseles) return;
  anchoCarruseles = window.innerWidth;
  ['activities', 'team'].forEach(function (name) {
    var c = carousels[name];
    if (!c || c.track.classList.contains('single')) return;
    c.index = 0;
    c.track.style.transform = '';
    syncSlideWidths(name);
    applyCentering(name);
    updateButtons(name);
  });
});

/* --- Animaciones scroll (IntersectionObserver) ---
   threshold bajo (0.05) y rootMargin amplio para que los elementos
   en el viewport al cargar también se muestren.
*/
if ('IntersectionObserver' in window) {
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target); /* una sola vez */
      }
    });
  }, { threshold: 0.05, rootMargin: '0px 0px -20px 0px' });

  document.querySelectorAll('.fade-up, .problem-item').forEach(function (el) {
    observer.observe(el);
  });
} else {
  /* Fallback: mostrar todo si IntersectionObserver no está disponible */
  document.querySelectorAll('.fade-up, .problem-item').forEach(function (el) {
    el.classList.add('visible');
  });
}

/* --- Asesorías: el precio cuenta desde 0 y un brillo suave sigue al mouse ---
   El HTML ya trae el precio real (S/ 20). Cuando la tarjeta aparece, el número sube
   de 0 a ese precio en poco más de un segundo y se queda ahí. Si algo falla (o la
   persona pidió "reducir movimiento"), se ve el precio real desde el inicio. */
(function () {
  var tarjeta = document.querySelector('.ase-card');
  if (!tarjeta) return;
  var calma = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var monto = tarjeta.querySelector('[data-contar]');
  var textoFinal = monto ? monto.textContent : '';
  var digitos = textoFinal.search(/\d/);
  var meta = digitos >= 0 ? parseInt(textoFinal.slice(digitos), 10) : 0;
  if (monto && meta > 0 && !calma && 'IntersectionObserver' in window && window.requestAnimationFrame) {
    var prefijo = textoFinal.slice(0, digitos);
    /* Mismos márgenes que el observador de .fade-up: el 0 aparece cuando la tarjeta
       todavía es transparente, nunca como precio quieto */
    var vigia = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      vigia.disconnect();
      if (document.visibilityState === 'hidden') return;
      /* Empieza junto con la entrada de la tarjeta (en computadora entra 0,45 s después) */
      var retraso = (parseFloat(getComputedStyle(tarjeta).transitionDelay) || 0) * 1000;
      var DURA = 1100, inicio = performance.now() + retraso, listo = false;
      function terminar() {
        if (listo) return;
        listo = true;
        monto.textContent = textoFinal;
      }
      monto.textContent = prefijo + '0';
      requestAnimationFrame(function paso(ahora) {
        if (listo) return;
        var t = Math.max(0, Math.min(1, (ahora - inicio) / DURA));
        if (t >= 1) { terminar(); return; }
        monto.textContent = prefijo + Math.round(meta * (1 - Math.pow(1 - t, 3)));
        requestAnimationFrame(paso);
      });
      /* Red de seguridad: si el navegador frena la animación, igual queda el precio real */
      setTimeout(terminar, retraso + DURA + 1500);
      window.addEventListener('beforeprint', terminar);
    }, { threshold: 0.05, rootMargin: '0px 0px -20px 0px' });
    vigia.observe(tarjeta);
  }

  /* Brillo: solo en computadoras con mouse. Se mueve una vez por cuadro como máximo
     y solo cambia el elemento del brillo, no el resto de la tarjeta. */
  var brillo = tarjeta.querySelector('.ase-brillo');
  if (!brillo || calma || !window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var px = 0, py = 0, programado = false, encendido = false;
  function moverBrillo() {
    programado = false;
    var r = tarjeta.getBoundingClientRect();
    brillo.style.setProperty('--x', Math.round(px - r.left) + 'px');
    brillo.style.setProperty('--y', Math.round(py - r.top) + 'px');
  }
  tarjeta.addEventListener('pointermove', function (e) {
    px = e.clientX; py = e.clientY;
    if (!encendido) { encendido = true; moverBrillo(); tarjeta.classList.add('con-brillo'); return; }
    if (!programado) { programado = true; requestAnimationFrame(moverBrillo); }
  });
  tarjeta.addEventListener('pointerleave', function () {
    encendido = false;
    tarjeta.classList.remove('con-brillo');
  });
})();

/* --- Dropdown "Recursos" (desktop + mobile acordeón) --- */
(function () {
  /* === Desktop === */
  var navDropdown = document.getElementById('navDropdown');
  var navDropdownTrigger = document.getElementById('navDropdownTrigger');

  if (navDropdown && navDropdownTrigger) {
    navDropdownTrigger.addEventListener('click', function (e) {
      e.stopPropagation();
      var isOpen = navDropdown.classList.toggle('open');
      navDropdownTrigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    document.addEventListener('click', function (e) {
      if (!navDropdown.contains(e.target) && navDropdown.classList.contains('open')) {
        navDropdown.classList.remove('open');
        navDropdownTrigger.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && navDropdown.classList.contains('open')) {
        navDropdown.classList.remove('open');
        navDropdownTrigger.setAttribute('aria-expanded', 'false');
        navDropdownTrigger.focus();
      }
    });

    var scrollTimer = null;
    window.addEventListener('scroll', function () {
      if (!navDropdown.classList.contains('open')) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(function () {
        navDropdown.classList.remove('open');
        navDropdownTrigger.setAttribute('aria-expanded', 'false');
      }, 80);
    }, { passive: true });
  }

  /* === Mobile (acordeón) === */
  var mobileDropdown = document.getElementById('mobileDropdown');
  var mobileDropdownTrigger = document.getElementById('mobileDropdownTrigger');

  if (mobileDropdown && mobileDropdownTrigger) {
    mobileDropdownTrigger.addEventListener('click', function () {
      var isOpen = mobileDropdown.classList.toggle('open');
      mobileDropdownTrigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  }
})();

/* --- Formulario de contacto --- */
function handleContactForm(event) {
  event.preventDefault();
  var form   = event.target;
  var action = form.action;
  if (action.includes('XXXXXXXX')) {
    var nombre  = form.nombre.value;
    var email   = form.email.value;
    var mensaje = form.mensaje.value;
    var subject = encodeURIComponent('Contacto desde rumbo.org.pe — ' + nombre);
    var body    = encodeURIComponent('Nombre: ' + nombre + '\nEmail: ' + email + '\n\n' + mensaje);
    window.location.href = 'mailto:rumbo.transformatufuturo@gmail.com?subject=' + subject + '&body=' + body;
  } else {
    fetch(action, {
      method: 'POST',
      body: new FormData(form),
      headers: { 'Accept': 'application/json' }
    }).then(function (r) {
      if (r.ok) {
        form.reset();
        document.getElementById('formSuccess').style.display = 'block';
      }
    });
  }
}


/* --- Pop-up de actividades ---
   Se configura desde los data-* de #popActividad en index.html:
     data-pop-id     identificador de la actividad. Al cambiarlo, el pop-up vuelve
                     a aparecer aunque la persona hubiera cerrado el anterior.
     data-pop-hasta  fecha ISO tras la cual deja de mostrarse solo.
     data-pop-delay  milisegundos de espera tras la pantalla de carga.
   Se muestra una vez por sesión; si la persona pulsa el botón de inscripción,
   no se le vuelve a mostrar esta actividad en ese navegador. */
(function () {
  var modal = document.getElementById('popActividad');
  if (!modal) return;

  var card    = modal.querySelector('.pop-card');
  var cuerpo  = modal.querySelector('.pop-body');
  var cta     = modal.querySelector('[data-pop-cta]');
  var cierres = modal.querySelectorAll('[data-pop-close]');

  var id    = modal.getAttribute('data-pop-id') || 'actividad';
  var hasta = modal.getAttribute('data-pop-hasta');
  /* 'siempre' = en cada carga de la pagina; 'sesion' = una vez por visita */
  var frecuencia = modal.getAttribute('data-pop-frecuencia') || 'siempre';
  var unaVezPorSesion = frecuencia === 'sesion';
  var delay = parseInt(modal.getAttribute('data-pop-delay'), 10);
  if (isNaN(delay)) delay = 700;

  var CLAVE_SESION = 'rumbo:popup:' + id;
  var CLAVE_HECHO  = 'rumbo:popup:' + id + ':registrado';

  var focoPrevio = null;
  var abierto    = false;

  /* Los modos privados de algunos navegadores lanzan al tocar el storage */
  function leer(store, clave) {
    try { return window[store].getItem(clave); } catch (e) { return null; }
  }
  function guardar(store, clave) {
    try { window[store].setItem(clave, '1'); } catch (e) {}
  }

  /* --- Bloqueo de scroll sin salto de layout --- */
  var padPrevio = '';
  function bloquearScroll(activo) {
    if (activo) {
      var barra = window.innerWidth - document.documentElement.clientWidth;
      padPrevio = document.body.style.paddingRight;
      if (barra > 0) document.body.style.paddingRight = barra + 'px';
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.body.style.paddingRight = padPrevio;
    }
  }

  function abrir() {
    if (abierto) return;
    abierto = true;
    focoPrevio = document.activeElement;
    modal.classList.add('is-open');
    bloquearScroll(true);
    /* El foco va a la tarjeta, no al CTA: enfocar un botón dentro de una
       zona con scroll la desplaza y escondería el título. */
    if (card) {
      try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); }
      card.scrollTop = 0;
      if (cuerpo) cuerpo.scrollTop = 0;
    }
  }

  function cerrar() {
    if (!abierto) return;
    abierto = false;
    modal.classList.remove('is-open');
    bloquearScroll(false);
    /* Solo se anota si el modo es 'sesion'. En 'siempre' no se guarda nada,
       para que cambiar de modo mas adelante no lo silencie con datos viejos. */
    if (unaVezPorSesion) guardar('sessionStorage', CLAVE_SESION);
    if (focoPrevio && focoPrevio.focus) focoPrevio.focus();
  }

  Array.prototype.forEach.call(cierres, function (el) {
    el.addEventListener('click', cerrar);
  });

  /* Inscribirse cuenta como atendido: no volver a interrumpir con esta actividad */
  if (cta) {
    cta.addEventListener('click', function () {
      if (unaVezPorSesion) {
        guardar('localStorage', CLAVE_HECHO);
        guardar('sessionStorage', CLAVE_SESION);
      }
      setTimeout(cerrar, 120);
    });
  }

  /* Escape para cerrar y Tab atrapado dentro de la tarjeta */
  document.addEventListener('keydown', function (e) {
    if (!abierto) return;

    if (e.key === 'Escape' || e.keyCode === 27) { cerrar(); return; }
    if (e.key !== 'Tab' && e.keyCode !== 9) return;

    var focoables = card.querySelectorAll('a[href], button:not([disabled])');
    if (!focoables.length) return;
    var primero = focoables[0];
    var ultimo  = focoables[focoables.length - 1];

    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault(); ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault(); primero.focus();
    }
  });

  /* --- ¿Corresponde mostrarlo? --- */
  function corresponde() {
    /* La actividad ya paso: no se muestra en ningun modo. */
    if (hasta) {
      var fin = new Date(hasta);
      if (!isNaN(fin.getTime()) && Date.now() > fin.getTime()) return false;
    }
    if (unaVezPorSesion) {
      if (leer('localStorage', CLAVE_HECHO) === '1') return false;
      if (leer('sessionStorage', CLAVE_SESION) === '1') return false;
    }
    return true;
  }

  if (corresponde()) {
    RUMBO_CARGA.listo(function () { setTimeout(abrir, delay); });
  }
})();
