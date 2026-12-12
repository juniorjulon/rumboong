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
7. [fotos livianas](#7-fotos-livianas)
8. [pop-up del inicio](#8-pop-up-del-inicio)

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

después de armar el bloque (paso 3), crea las copias livianas: ver [7. fotos livianas](#7-fotos-livianas).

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

**paso 1: sube la foto** (si la hay) a `assets/team/nombre-apellido.jpg`, tal como te la mandaron (de preferencia cuadrada o vertical, con la cara arriba y al centro). si no hay foto, la tarjeta muestra una silueta.

**después del paso 2**, crea la copia liviana de la foto: ver [7. fotos livianas](#7-fotos-livianas). la web debe usar la copia de `assets/team/web/`, nunca el original pesado.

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

## 7. fotos livianas

las fotos de celular pesan de 2 a 10 MB. si la web las carga así, se pone lenta (sobre todo en celular). por eso la web nunca usa la foto original: usa una **copia liviana** guardada en una carpeta `web/`. el original se queda donde lo subiste, sin cambios.

### reglas

| sección | la copia va en | tamaño de la copia | calidad | se usa el original si |
|---|---|---|---|---|
| equipo | `assets/team/web/nombre-apellido.jpg` | 330 px por el lado más corto | JPG 85 % | mide 400 px o menos por el lado corto y pesa 60 KB o menos |
| actividades | `assets/actividades/web/actividad-N-K.jpg` | 1600 px por el lado más largo | JPG 82 % | mide 1600 px o menos por el lado largo y pesa 300 KB o menos |

- la copia se llama como el original, en minúsculas y terminada en `.jpg` (en actividades: `actividad-10-1.jpg` para `Actividad 10/actividad_10_1.png`).
- sirven fotos JPG, PNG o WEBP. las fotos **HEIC** (iPhone) y **RAW** (CR2, NEF) no se ven en los navegadores: expórtalas antes como JPG.
- la copia respeta la orientación de la foto del celular (no sale girada).
- resultado típico: una foto de equipo de 2 MB queda en unos 15 KB y una de actividad, entre 100 y 200 KB.

### cómo hacerlo (automático)

1. sube la foto original a su carpeta (`assets/team/` o `assets/actividades/Actividad N/`).
2. en `index.html`, pon en el `<img>` la ruta de ese original (por ejemplo `assets/team/ana-perez.jpg`).
3. abre una terminal en la carpeta del repositorio y escribe:
   ```
   node herramientas/optimizar-fotos.mjs
   ```
   crea las copias que falten en `web/` y cambia las rutas de `index.html` para que usen las copias. si solo quieres ver lo que haría, agrega `--revisar` al final.
4. revisa la página y haz el commit con la foto original y su copia de `web/`.

necesita **node** (versión 22 o más nueva) y **google chrome** o **microsoft edge** instalados. también puedes pedirle a la IA: "optimiza las fotos según la sección 7 de guia-contenido.md".

### cómo hacerlo (a mano)

si no puedes usar la terminal, entra a [squoosh.app](https://squoosh.app):

1. abre la foto y, en **resize**, deja el lado indicado en la tabla (equipo: 330 px el lado corto; actividades: 1600 px el lado largo).
2. elige **MozJPEG** con calidad 85 (equipo) u 82 (actividades).
3. descárgala con el nombre de la tabla, guárdala en la carpeta `web/` y usa esa ruta en el `<img>`.

---

## 8. pop-up del inicio

el aviso que aparece al entrar a la web. está en `index.html`: busca `id="popActividad"`. el detalle técnico está en `DESIGN-SYSTEM.md`, sección "Pop-up de actividades".

### cómo está ahora (rifa rumbo 2.0, diciembre de 2026)

- **imagen:** `assets/popup-rifa-rumbo-2-0.webp` y `.jpg`, copias livianas del original `assets/Pop up - Rifa Rumbo 2.0.png` (que la web no usa).
- **se oculta solo** después del 31 de diciembre de 2026, 11:59 p. m. (`data-pop-hasta`).
- **botón "Adquiere tu rifa":** al tocarlo, aparecen dos botones, **WhatsApp** e **Instagram**. los dos llevan el mismo mensaje: "Hola RUMBO, quiero adquirir mi rifa solidaria de S/ 5 para el sorteo del 31 de diciembre."
  - **whatsapp en celular:** abre la app con el mensaje escrito. la persona solo toca enviar.
  - **whatsapp en computadora:** abre directo WhatsApp Web con el mensaje escrito. si no tiene sesión, WhatsApp muestra su código QR. si vuelve a tocar el botón, se usa la misma pestaña de WhatsApp que abrió la web, no una nueva.
  - **instagram:** Instagram no deja dejar un mensaje escrito con un enlace. la web lo copia al tocar el botón y la persona lo pega en el chat de @rumbo.ong.

### qué cambiar para otro anuncio

| qué | dónde, en `#popActividad` |
|---|---|
| mensaje de WhatsApp e Instagram | `data-pop-mensaje="…"` (uno solo para los dos) |
| fecha en que deja de salir | `data-pop-hasta="2026-12-31T23:59:59-05:00"` |
| nombre del anuncio | `data-pop-id` (cámbialo en cada anuncio nuevo) |
| número de WhatsApp | `href="https://wa.me/51933285212"` del botón de WhatsApp |
| cuenta de Instagram | `href="https://ig.me/m/rumbo.ong"` del botón de Instagram |
| imagen | las dos rutas de `pop-poster` y el `alt` (descripción del afiche) |
| textos | `pop-eyebrow`, título `<h2>`, párrafo y los 4 datos de `pop-facts` |

para la imagen, haz una copia liviana de 1080 × 1350 px y no uses el PNG original (pesa más de 1 MB). puedes pedirle a la IA: "cambia la imagen del pop-up por … según la sección 8 de guia-contenido.md".

### cómo apagarlo

pon en `data-pop-hasta` una fecha que ya pasó. el pop-up deja de salir sin borrar nada.

---

## consejos generales

- **guardar y verificar:** ctrl + s en el editor, luego ctrl + shift + r en el navegador
- **si algo se rompe:** ctrl + z para deshacer
- **nombres de archivos:** solo minúsculas, guiones, sin espacios ni tildes — `colegio-san-jose-1.jpg` ✔ — `Colegio San José (1).JPG` ✗
- **fotos de actividades:** proporción 16:9 (landscape)
- **fotos de equipo:** cuadradas o verticales, con la cara arriba y al centro
- **peso de las fotos:** la web siempre usa la copia liviana de la carpeta `web/` (ver [7. fotos livianas](#7-fotos-livianas))
- **cambios que no se ven en producción:** revisa la sección de despliegue en `design-system.md`
