# Guía del CRM de RUMBO: Planificación Rumbo 2027

Este archivo explica qué se está construyendo, cómo va el avance y qué falta. Se actualiza en cada bloque de trabajo.

> Última actualización: 9 de diciembre de 2026. **Estado: versión 2 lista para publicar (sigue siendo de prueba).**

## 1. Qué es

Una página privada del equipo para armar la planificación 2027 de RUMBO y "jugar" con ella: mover actividades entre meses y trimestres (Q), cambiar fechas, modalidad o tipo, y ver todo a la vez en un tablero y en una tabla.

Es la **primera página del CRM** y una **versión de prueba**. Más adelante se pasará a Supabase, con inicio de sesión del equipo y permisos.

## 2. Cómo se entra

- Escribe a mano **rumbo.org.pe/CRM** (con mayúsculas). No hay ningún botón ni enlace en la web, y Google no la muestra en búsquedas.
- La primera vez, pega tu **clave de GitHub** (ver la sección 5). Sin clave, la página no muestra nada.
- **Modo de prueba:** `rumbo.org.pe/CRM/?local=1` guarda solo en tu navegador y no toca GitHub. Sirve para probar sin miedo.

## 3. Qué se decidió

| Tema | Decisión |
|---|---|
| Dónde vive | Carpeta `CRM/` del repositorio de la web. Sin enlaces desde rumbo.org.pe. |
| Dónde se guarda | En GitHub, automático, en la rama aparte `crm-datos` del repositorio `rumboong`. Cada guardado queda como una versión. |
| Quién edita | Los administradores, cada uno con su propia clave de GitHub. Si dos guardan a la vez, la página avisa en vez de borrar lo del otro. |
| Privacidad | Los datos quedan **públicos** en GitHub. No escribas datos personales (teléfonos o correos de estudiantes). El Word y el Excel de esta carpeta **no** se suben. |
| Pestañas | **Resumen**, **Vista visual** (tablero por Q y línea de tiempo de 12 meses), **Tabla** y **Parámetros**. Lo que cambias en una se ve al instante en las demás. |
| Resumen | Cifras del año, metas por trimestre, actividades por mes (presencial, virtual y otra modalidad), por línea, por estado y por tipo de actividad con su meta. No usa filtros: siempre cuenta todo menos lo cancelado. |
| Tipos de actividad | Cada tipo pertenece a una línea (por ejemplo, Rifa es de Financiamiento). Al elegir el tipo en una actividad, la línea se pone sola. Un mismo nombre puede estar en dos líneas. Se crean y se cambian en **Parámetros**. |
| Parámetros | Tres secciones: **Tipos de actividad**, **Metas** y **Listas**. Cada cambio se guarda al momento y se puede deshacer. Si algo se usa, antes de borrarlo se elige a dónde pasa. |
| Símbolos y filtros | Color por línea del planning e ícono por modalidad. Los filtros rápidos por línea van en una sola fila; la modalidad y el estado son listas junto al buscador. Los símbolos se explican en una línea pequeña de la vista visual. |
| Fechas | Un día, varios días (rango de fechas, puede cruzar meses), solo mes, varios meses (franja sin días) o solo Q. |
| Varios meses en el tablero | Ya no hay una caja "Varios meses": lo que dura varios meses aparece en **cada mes** que toca. Al arrastrarlo, se corre según el mes desde el que lo agarras. |
| Al mover a otro mes | Se mantiene el número de día (20 de marzo pasa a 20 de mayo). Si el mes no tiene ese día, queda el último día del mes. |
| Celular | Botón **Mover a…** en cada tarjeta, en vez de arrastrar. |
| Extras | Deshacer y rehacer, historial de versiones, metas por Q y por tipo, feriados de Perú 2027 y exportar o importar Excel. **Historial**, **Exportar** e **Importar** son botones a la vista, arriba a la derecha. |
| Tabla | Las columnas del Excel original más **Lugar o sede**. Responsable se divide en **Área** y **Persona**. |
| Financiamiento | Solo eventos y servicios pagados del Plan de financiamiento, **sin montos** ni presupuesto. Van con mes o franja, sin día exacto. |

## 4. Plan de trabajo y avance

Leyenda: ✅ listo, 🔨 en curso, ⏳ pendiente.

| # | Bloque | Estado |
|---|---|---|
| 1 | Guía (este archivo) y exclusión del Word y el Excel del commit | ✅ |
| 2 | Contenido inicial: actividades del Excel, actividades internas y de financiamiento, listas y metas | ✅ |
| 3 | Página base: entrada con clave, guardado en GitHub, modo de prueba, aviso de choques | ✅ |
| 4 | Vista visual: tablero por Q con meses, franjas y "Sin mes" | ✅ |
| 5 | Vista visual: línea de tiempo de 12 meses por línea del planning | ✅ |
| 6 | Tabla editable con filas que se arrastran | ✅ |
| 7 | Ficha de actividad, nueva actividad, duplicar, eliminar y Mover a… | ✅ |
| 8 | Deshacer, rehacer e historial de versiones de GitHub | ✅ |
| 9 | Metas por Q, contador de financiamiento, feriados, filtros y listas editables | ✅ |
| 10 | Exportar e importar Excel | ✅ |
| 11 | Pruebas en 320, 390, 768, 1024 y 1280 px | ✅ |
| 12 | Documentación final (`docs/crm/planificacion.md` y `AGENTS.md`) | ✅ |
| 13 | Versión 2: pestaña **Parámetros** (tipos con su línea, metas y listas) | ✅ |
| 14 | Versión 2: pestaña **Resumen** | ✅ |
| 15 | Versión 2: el tablero muestra lo de varios meses en cada mes | ✅ |
| 16 | Versión 2: **varios días** (rango de fechas) en la ficha y en la tabla | ✅ |
| 17 | Versión 2: filtros rápidos en una fila y botones de Historial, Exportar e Importar a la vista | ✅ |
| 18 | Versión 2: revisión en celular, tablet y computadora (10 anchos) | ✅ |

**Ahora mismo:** la versión 2 está lista para publicar. Si ya guardaste la planificación con la versión 1, se abre igual: los tipos toman la línea que ya usaban sus actividades y nada se mueve. Se guarda en el formato nuevo con tu primer cambio.

### Qué se probó en la versión 2 (9 de diciembre de 2026)

| Prueba | Resultado |
|---|---|
| Reglas nuevas: varios días (orden, textos, mover a otro mes conservando cuánto dura, fin de año, feriados dentro del rango), tipos con línea, paso del formato 1 al 2 | 74 de 74 |
| Reglas de la versión 1 (fechas, feriados, mover) | 52 de 52 |
| Computadora: tablero con varios meses, arrastrar franjas, nueva actividad con varios días, tabla (rango, mes, Q, tipo y línea), línea de tiempo, Parámetros (tipos, metas y listas con sus validaciones), filtros, Excel con rangos, guardar y recargar, datos de una versión más nueva | 86 de 86 |
| Datos de la versión 1, Excel original del equipo, teclado y celular con toques | 31 de 31 |
| Guardado en GitHub con un GitHub simulado | 22 de 22 |
| Interacciones de la versión 1 (arrastrar, ficha, duplicar, eliminar, deshacer, filtros) | 25 de 25 |
| 320, 360, 390, 414, 768, 1024, 1280 y 1440 px, y celular horizontal: sin scroll horizontal, sin nombres cortados en Parámetros, botones de 44 px con dedos | Bien |
| Errores en la consola del navegador | Ninguno |

### Qué se probó en la versión 1 (8 de diciembre de 2026)

### Qué se probó (8 de diciembre de 2026)

| Prueba | Resultado |
|---|---|
| Reglas de fechas: mismo número de día, meses cortos, franjas, feriados y fines de semana largos de 2027 | 52 de 52 |
| Computadora: arrastrar en tablero, línea de tiempo y tabla; Mover a…; ficha; nueva, duplicar y eliminar; deshacer y rehacer; filtros | 25 de 25 |
| Metas, listas (cambiar nombre en todas las actividades), historial | Bien |
| Excel: exportar y volver a importar sin perder nada (tildes, comillas, saltos de línea); importar el Excel original del equipo (19 actividades) | Bien |
| Guardado en GitHub con un GitHub simulado: crear la rama, guardar, juntar cambios, ver lo de otra persona, choque con sus 3 opciones, historial y restaurar, sin internet, recargar, salir, clave de solo lectura | 22 de 22 |
| Celular y tablet (320, 390, 768) y computadora (1024, 1280): sin scroll horizontal, botones de 44 px, ventanas con el botón principal siempre visible | Bien |
| Errores en la consola del navegador | Ninguno |

**Ajustes que salieron de las pruebas:** el contador de cada Q ahora incluye lo de "Varios meses"; en la leyenda, el primer toque deja ver solo esa línea o modalidad; las copias dicen "(copia)"; la tabla tiene columnas más anchas; en celular la cabecera es más corta y los avisos no tapan los botones de las ventanas; al volver internet se guarda enseguida.

**No se probó con el GitHub real**, para no escribir en el repositorio sin tu permiso. Se probará cuando entres por primera vez con tu clave.

## 5. Tu clave de GitHub (se hace una vez cada 90 días)

Los pasos completos, con el nombre de cada botón de GitHub, están en `docs/crm/planificacion.md`, sección 2. En corto:

- **Cuenta dueña del repositorio (`juniorjulon`):** GitHub, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, **Generate new token**. Solo el repositorio `rumboong`, permiso **Contents: Read and write**, 90 días.
- **Otras personas administradoras:** primero las invitas como colaboradoras del repositorio. Ellas crean una clave **Tokens (classic)** con solo la casilla **public_repo** y 90 días. (GitHub no deja usar claves "Fine-grained" en repositorios de otra cuenta.)
- La clave se pega en rumbo.org.pe/CRM. Trátala como una contraseña de la web.

## 6. Pendiente para la fase Supabase

- Inicio de sesión con la cuenta del panel, sin claves de GitHub.
- Los administradores editan y la vista se da con una casilla nueva en Equipo.
- Guardado en la base de datos, con cambios en vivo entre varias personas.
