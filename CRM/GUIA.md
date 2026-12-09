# Guía del CRM de RUMBO: Planificación Rumbo 2027

Este archivo explica qué se está construyendo, cómo va el avance y qué falta. Se actualiza en cada bloque de trabajo.

> Última actualización: 8 de diciembre de 2026. **Estado: lista para publicar (versión de prueba).**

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
| Pestañas | **Vista visual** (tablero por Q y línea de tiempo de 12 meses) y **Tabla** con todo el detalle. Lo que cambias en una se ve al instante en la otra. |
| Símbolos | Color por línea del planning e ícono por modalidad, con leyenda fija. |
| Fechas | Día exacto, solo mes, solo Q o varios meses (franja). |
| Al mover a otro mes | Se mantiene el número de día (20 de marzo pasa a 20 de mayo). Si el mes no tiene ese día, queda el último día del mes. |
| Celular | Botón **Mover a…** en cada tarjeta, en vez de arrastrar. |
| Extras | Deshacer y rehacer, historial de versiones, metas por Q, contador de financiamiento, feriados de Perú 2027, listas editables y exportar o importar Excel. |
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

**Ahora mismo:** lista para publicar. Falta que la subas con GitHub Desktop, crees tu clave y cargues el plan inicial.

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
