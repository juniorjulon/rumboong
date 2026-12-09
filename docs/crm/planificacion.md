# Planificación Rumbo 2027: manual

Página privada del equipo para armar la planificación 2027 y moverla con libertad: actividades entre meses y trimestres (Q), fechas, modalidad, tipo y responsables. Es la primera página del CRM de RUMBO y por ahora es una **versión de prueba** que guarda en GitHub. Más adelante pasará a Supabase (ver el final).

## 1. Cómo entrar

1. Escribe a mano **rumbo.org.pe/CRM** (con mayúsculas). No hay botones ni enlaces hacia esta página en la web, y Google no la muestra.
2. Pega tu **clave de GitHub** (sección 2) y toca **Entrar**.
3. Si marcas **Recordarme en este navegador**, la próxima vez entras directo. No lo marques en una computadora compartida.

La primera vez no hay nada guardado. Toca **Cargar el plan inicial 2027** para empezar con:

- las 19 actividades del Excel "Planning Rumbo 2027";
- 9 actividades internas del equipo (preparación, voluntarios, integración, aniversario, asesorías);
- 28 actividades de financiamiento del plan (rifas, Rumbo Fest, Café con Rumbo, talleres pagados, clases y ventas), **sin montos ni presupuesto**.

**Modo de prueba:** `rumbo.org.pe/CRM/?local=1` funciona igual pero guarda solo en tu navegador. Sirve para practicar sin tocar la planificación real.

## 2. Tu clave de GitHub (una vez cada 90 días)

La clave le permite a la página guardar en el repositorio de la web. **Trátala como una contraseña de la web:** quien la tenga puede cambiar archivos del sitio. No la mandes por WhatsApp ni la pegues en otro lugar.

### Si eres la dueña o el dueño del repositorio (cuenta `juniorjulon`)

1. En GitHub, toca tu foto (arriba a la derecha) y entra a **Settings**.
2. Abajo a la izquierda: **Developer settings**, luego **Personal access tokens** y **Fine-grained tokens**.
3. Toca **Generate new token** y completa:
   - **Token name:** `CRM RUMBO`.
   - **Expiration:** 90 días.
   - **Repository access:** **Only select repositories** y elige `rumboong`.
   - **Permissions:** agrega **Contents** con acceso **Read and write**. No agregues nada más.
4. Toca **Generate token** y copia la clave (empieza con `github_pat_`). GitHub la muestra **una sola vez**.
5. Pégala en rumbo.org.pe/CRM.

### Si eres otra persona administradora

Primero, la cuenta `juniorjulon` debe invitarte como colaborador(a) del repositorio `rumboong` (en GitHub: **Settings** del repositorio, **Collaborators**, **Add people**). Acepta la invitación que te llega por correo.

Las claves "Fine-grained" no sirven para repositorios de otra persona, así que se usa una clave clásica:

1. En GitHub: tu foto, **Settings**, **Developer settings**, **Personal access tokens**, **Tokens (classic)**.
2. **Generate new token (classic)**:
   - **Note:** `CRM RUMBO`.
   - **Expiration:** 90 días.
   - Marca **solo** la casilla **public_repo**.
3. Toca **Generate token**, copia la clave (empieza con `ghp_`) y pégala en rumbo.org.pe/CRM.

Ojo: una clave clásica con `public_repo` también puede escribir en tus otros repositorios públicos. Guárdala bien.

### Si la clave vence o se pierde

- Cuando vence, la página te pide una nueva. Crea otra con los mismos pasos.
- Si crees que alguien más la vio, bórrala en GitHub (en la misma lista de claves, **Delete**) y crea otra.
- **Salir** (arriba a la derecha) borra la clave de ese navegador.

## 3. Cómo se usa

### Dos pestañas que muestran lo mismo

- **Vista visual** tiene dos formas, con el selector **Tablero por Q** o **Línea de tiempo**:
  - **Tablero por Q:** cuatro columnas (Q1 a Q4). Cada una tiene sus 3 meses, una franja **Varios meses** y **Sin mes en Qn** para lo que aún no tiene mes.
  - **Línea de tiempo:** una fila por línea del planning y 12 columnas de meses. Lo que dura varios meses se ve como una barra larga. Puedes ver el año completo o un solo Q.
- **Tabla:** todas las columnas del Excel original más **Lugar o sede**, y Responsable separado en **Área** y **Persona**. Se escribe directo en las celdas.

Lo que cambias en una pestaña se ve al instante en la otra.

### Cómo se lee una tarjeta

- **Color** de la tarjeta: la línea del planning (Charlas en colegios, Financiamiento, etc.).
- **Ícono:** la modalidad (Presencial, Virtual o No aplica).
- **Borde punteado:** fecha por definir (solo mes o solo Q).
- **Rayas suaves:** dura varios meses.
- **Triángulo de aviso:** cae en feriado o en fin de semana largo (feriados de Perú 2027).
- **Banderita con número** junto al mes: cuántos feriados tiene ese mes. Pasa el mouse para verlos.

### Mover actividades

| Dónde | Cómo |
|---|---|
| Tablero, en computadora | Arrastra la tarjeta a otro mes, a "Sin mes" o a otra posición. |
| Línea de tiempo, en computadora | Arrastra la tarjeta a otro mes o a otra fila (cambia también la línea del planning). |
| Celular y tablet | Toca el botón de flechas de la tarjeta (**Mover a…**) y elige el mes. |
| Tabla | Cambia **Trimestre** o **Mes**, o arrastra la fila desde su asa (los seis puntitos) hasta otra fila. |
| Ficha | En **Cuándo** eliges día exacto, solo mes, solo Q o varios meses. |

**Regla al mover:** si tenía día exacto, se mantiene el número de día (20 de marzo pasa al 20 de mayo). Si el mes no tiene ese día, queda el último día del mes. Si el nuevo día cae domingo, feriado o fin de semana largo, la página te avisa.

### Lo demás

- **Nueva actividad:** botón azul, o el **+** de cada mes (ya queda en ese mes).
- **Ficha:** toca una tarjeta o el lápiz de la tabla. Desde ahí puedes **Duplicar** o **Eliminar**.
- **Deshacer y rehacer:** las flechas junto a "Nueva actividad", o `Ctrl + Z` y `Ctrl + Y`. También el botón **Deshacer** de cada aviso.
- **Filtros:**
  - En la leyenda, el primer toque en una línea o modalidad deja ver **solo esa**. Los siguientes toques suman o quitan otras. Si quitas todas, vuelve a verse todo.
  - Arriba también puedes buscar por texto y filtrar por estado.
  - **Quitar filtros** limpia todo.
- **Metas por Q:** cada Q cuenta presenciales y virtuales contra la meta (2 y 2). Solo cuentan las líneas marcadas "Cuenta en metas" en **Listas**. Debajo está el contador de financiamiento del año. Se cambian en **Más**, **Metas**.
- **Listas:** en **Más**, **Listas** cambias líneas (y su color), modalidades (y su ícono), tipos, estados, costos y áreas. Si cambias un nombre, se cambia en todas las actividades. No se puede borrar algo que todavía se usa.
- **Excel:**
  - **Más**, **Exportar a Excel** baja todo, con una hoja de actividades y otra de listas.
  - **Importar desde Excel** acepta ese mismo archivo o el formato del Excel original del equipo, y te deja agregar o reemplazar. No borres la columna "Cuándo (no borrar)": ahí va la fecha en un formato que la página entiende.

## 4. Cómo se guarda

- **Solo.** Unos segundos después de cada cambio se guarda en GitHub. Si haces varios cambios seguidos, se juntan en un solo guardado.
- El indicador de arriba dice en qué va: **Cambios por guardar**, **Guardando…**, **Guardado en GitHub** o un aviso.
- **Sin internet:** la página reintenta sola y guarda apenas vuelve la conexión. No cierres la pestaña mientras diga "Cambios por guardar"; si lo intentas, el navegador te avisa.
- **Varias personas a la vez:**
  - Cada 45 segundos, y cada vez que vuelves a la pestaña, la página revisa si alguien más guardó. Si tú no tienes cambios pendientes, carga lo nuevo y te avisa.
  - Si las dos personas cambiaron algo, nunca se borra nada sin preguntar. Aparece **Otra persona guardó cambios** con tres opciones:
    - **Bajar los míos en Excel:** guarda una copia de lo tuyo.
    - **Ver la versión nueva:** carga lo de la otra persona. Si luego tocas Deshacer, vuelve lo tuyo.
    - **Guardar los míos encima:** reemplaza lo de la otra persona.
- **Historial de versiones** (en **Más**): cada guardado queda como una versión, con fecha, autor(a) y qué cambió. **Restaurar** carga una versión anterior como un cambio nuevo, que también se puede deshacer.

## 5. Dónde quedan los datos

- En el repositorio de la web (`juniorjulon/rumboong`), en una **rama aparte** llamada `crm-datos`, archivo `CRM/datos/planificacion-2027.json`. La rama se crea sola la primera vez que se guarda.
- La rama `crm-datos` **no cambia la web publicada**: la web sale de `main`. En GitHub Desktop sigue trabajando en `main` y no mezcles (merge) `crm-datos` con `main`.
- **Los datos son públicos:** el repositorio se puede ver en GitHub. No escribas datos personales (teléfonos, correos o nombres de estudiantes) en ninguna actividad ni nota.
- El Word "Plan financimiento Rumbo 2027" y el Excel "Planning Rumbo 2027" de la carpeta `CRM/` **no se suben**: están excluidos en `.gitignore`.

## 6. Para quien programe

| Archivo | Qué hace |
|---|---|
| `CRM/index.html` | Estructura, entrada con clave, barra y pestañas. `noindex`, sin `Referer` y con política de seguridad (CSP) que solo permite hablar con `api.github.com` y cargar SheetJS. |
| `CRM/css/planificacion.css` | Estilos propios. Reutiliza `css/asesorias.css` y `css/panel.css` (tokens, botones, chips, modales). |
| `CRM/js/plan-base.js` | Utilidades: fechas en UTC, feriados de Perú 2027, reglas de mover, textos, limpieza de datos (`normalizarDatos`), avisos y ventanas. |
| `CRM/js/plan-guardado.js` | Guardado en GitHub (API de contenidos con `sha` para detectar choques, `ETag` para revisar sin gastar el límite) y modo de prueba en `localStorage`. Guardado automático agrupado. |
| `CRM/js/plan-vistas.js` | Tablero por Q, línea de tiempo, tabla, resumen de metas y leyenda. Arrastrar y soltar. |
| `CRM/js/plan-app.js` | Estado, deshacer y rehacer, ficha, Mover a…, metas, listas, historial, Excel, filtros y arranque. |
| `CRM/plan-inicial-2027.json` | Plan inicial que se carga con el botón. Editarlo no cambia lo ya guardado en GitHub. |
| `CRM/GUIA.md` | Decisiones y avance de la construcción. |

**Formato de cada actividad:**

```json
{ "id": "a001", "titulo": "…", "linea": "Charlas en colegios", "tipo": "…", "modalidad": "Virtual",
  "cuando": { "tipo": "dia", "fecha": "2027-01-30" },
  "publico": "…", "lugar": "…", "costo": "Gratis", "estado": "Tentativa",
  "area": "", "persona": "", "notas": "", "orden": 0 }
```

`cuando` puede ser `{ "tipo": "dia", "fecha": "AAAA-MM-DD" }`, `{ "tipo": "mes", "mes": 1-12 }`, `{ "tipo": "q", "q": 1-4 }` o `{ "tipo": "rango", "desde": 1-12, "hasta": 1-12 }`. Todo lo que entra (GitHub, Excel o versión restaurada) pasa por `normalizarDatos`, que limpia largos, colores, íconos e ids.

**Probar:** servidor local en la raíz del repositorio y `CRM/?local=1`. Sin `?local=1` se escribe en GitHub de verdad. En pruebas automáticas, reemplaza `fetch` hacia `api.github.com`.

**Si cambias un `.css` o `.js` del CRM**, sube su `?v=` en `CRM/index.html`.

## 7. Pendiente para la fase Supabase

- Entrar con la cuenta del panel, sin claves de GitHub.
- Los administradores editan. Ver la planificación se da con una casilla nueva en Equipo.
- Guardar en la base de datos (privada), con cambios en vivo entre varias personas.
- Pasar el plan desde GitHub con **Exportar a Excel** e **Importar desde Excel**.
