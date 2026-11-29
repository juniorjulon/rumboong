# guía de contenido — rumbo

> cómo actualizar las secciones del sitio web sin romper nada.
> solo necesitas editar `index.html` y subir fotos a la carpeta correcta.

---

## índice

1. [actividades](#1-actividades)
2. [equipo](#2-equipo)
3. [faq](#3-faq)
4. [link de whatsapp](#4-link-de-whatsapp)
5. [formulario de contacto](#5-formulario-de-contacto)
6. [auto-avance de fotos](#6-auto-avance-de-fotos)

---

## 1. actividades

### agregar una nueva actividad

**paso 1 — sube las fotos**

copia las fotos a `assets/actividades/`. usa el formato:
```
actividad3-nombre-del-evento-1.jpg
actividad3-nombre-del-evento-2.jpg
```
reglas: solo minúsculas, guiones en vez de espacios, sin tildes ni ñ.

**paso 2 — abre `index.html` y busca** (ctrl + f):
```
activity-slide
```
copia un bloque completo — desde `<div class="activity-slide">` hasta su `</div>` de cierre — y pégalo justo después del último.

**paso 3 — rellena el bloque copiado:**

```html
<div class="activity-slide">
  <div class="act-card">
    <div class="mini-photos">
      <img src="assets/actividades/actividad3-nombre-1.jpg" alt="Descripción del evento">
      <img src="assets/actividades/actividad3-nombre-2.jpg" alt="Descripción del evento">
    </div>
    <div class="act-body">
      <span class="act-tag">Nombre del taller</span>
      <h3>Nombre del colegio o evento</h3>
      <div class="act-meta">
        <span>📅 Mes 2025</span>
        <span>👥 XX estudiantes</span>
      </div>
      <p class="act-quote">"Testimonio real de un estudiante o docente."</p>
    </div>
  </div>
</div>
```

| campo | qué poner |
|---|---|
| `actividad3-nombre-1.jpg` | nombre real del archivo de foto |
| `alt="..."` | descripción breve del evento |
| `act-tag` | nombre del taller, ej: `Orientación vocacional` |
| `<h3>` | nombre del colegio o evento |
| `📅 Mes 2025` | fecha real, ej: `Marzo 2026` |
| `👥 XX estudiantes` | número real |
| `act-quote` | testimonio entre comillas |

**fotos:** puedes poner tantas `<img>` como quieras dentro de `.mini-photos`. si hay más de una, aparecen los puntos de navegación automáticamente.

### editar una actividad existente

busca (ctrl + f) el nombre del colegio. edita el campo que necesitas.

### eliminar una actividad

elimina el bloque completo desde `<div class="activity-slide">` hasta su `</div>` de cierre.

---

## 2. equipo

la sección tiene dos pestañas: **líderes** y **voluntarios**. cada persona es un bloque `<li class="eq-card">` dentro de su lista. los números de las pestañas, las páginas del celular y la altura de las tarjetas se calculan solos.

### agregar un miembro

**paso 1: sube la foto** (si la hay) a `assets/team/nombre-apellido.jpg`. debe ser cuadrada (400×400 px o más) y liviana (menos de 200 KB). si no hay foto, la tarjeta muestra una silueta.

**paso 2: busca** `id="eqLideres"` (líderes) o `id="eqVoluntarios"` (voluntarios) en `index.html`. copia el bloque de una persona de esa lista y pégalo antes del `</ul>` que la cierra. si la persona tiene linkedin, copia el bloque de alguien que también lo tenga (así se copia el ícono). cada bloque se ve así:

```html
<li class="eq-card">
  <a class="eq-li" href="https://www.linkedin.com/in/perfil" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn de Nombre Apellido" title="Ver LinkedIn"><span><svg …>…</svg></span></a>
  <div class="eq-foto"><img src="assets/team/nombre-apellido.jpg" alt="Nombre Apellido" width="76" height="76" loading="lazy" draggable="false" oncontextmenu="return false"></div>
  <h3 class="eq-nombre">Nombre Apellido</h3>
  <p class="eq-cargo">Cargo o área en RUMBO</p>
  <p class="eq-estudios">Carrera (Universidad)</p>
  <p class="eq-trabajo">Puesto en Empresa</p>
</li>
```

- **sin linkedin:** borra la línea `<a class="eq-li" …>`. la tarjeta no lleva a ningún lado.
- **sin foto:** deja `<div class="eq-foto"></div>` vacío. sale una silueta.
- **sin trabajo:** borra la línea `<p class="eq-trabajo">`.
- **voluntarios:** en `eq-cargo` va solo el área (por ejemplo, `Operaciones`).

### editar un miembro existente

busca el nombre de la persona y modifica el campo necesario. cambia también el `alt` de la foto y el `aria-label` del linkedin si cambias el nombre.

### eliminar un miembro

elimina el bloque desde `<li class="eq-card">` hasta su `</li>`.

---

## 3. faq

el faq tiene 3 grupos: `colegios`, `aliados`, `estudiantes`.

### agregar una pregunta

busca el grupo donde quieres agregarla, ej: `data-group="colegios"`. dentro de ese bloque, copia cualquier pregunta existente y pégala antes del `</div>` de cierre del grupo:

```html
<details class="faq-item">
  <summary>¿La pregunta va aquí?</summary>
  <div class="faq-item-body"><p>La respuesta va aquí.</p></div>
</details>
```

### editar una pregunta o respuesta

busca el texto de la pregunta y edítalo directamente.

### eliminar una pregunta

elimina el bloque `<details class="faq-item">...</details>` completo.

---

## 4. link de whatsapp

busca `chat.whatsapp.com` en `index.html`. aparece en el navbar. reemplaza la url completa con el nuevo enlace.

---

## 5. formulario de contacto

el formulario ya está configurado con formspree (`xaqlrnae`). si necesitas cambiarlo:

1. ve a [formspree.io](https://formspree.io) y crea un nuevo formulario con `rumbo.transformatufuturo@gmail.com`
2. copia el id que te dan (ej: `xyzabc12`)
3. busca `formspree.io/f/` en `index.html` y reemplaza el id

---

## 6. auto-avance de fotos

controla si las fotos del mini-carrusel avanzan solas en la sección de actividades.

busca `data-autoplay` en `index.html`:
```html
data-autoplay="true" data-autoplay-ms="3000"
```

| valor | efecto |
|---|---|
| `data-autoplay="true"` | avance automático activado |
| `data-autoplay="false"` | desactivado |
| `data-autoplay-ms="3000"` | velocidad en milisegundos (3000 = 3 segundos) |

---

## consejos generales

- **guardar y verificar:** ctrl + s en el editor, luego ctrl + shift + r en el navegador
- **si algo se rompe:** ctrl + z para deshacer
- **nombres de archivos:** solo minúsculas, guiones, sin espacios ni tildes — `colegio-san-jose-1.jpg` ✔ — `Colegio San José (1).JPG` ✗
- **fotos de actividades:** proporción 16:9 (landscape)
- **fotos de equipo:** cuadradas
- **cambios que no se ven en producción:** revisa la sección de despliegue en `design-system.md`
