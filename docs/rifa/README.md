# Tickets virtuales de la rifa

- **Compradores:** `rumbo.org.pe/rifa.html`. Buscan por número, por nombres y apellidos, o con el QR.
- **Equipo:** `rumbo.org.pe/rifa-equipo.html`. Es una página aparte, sin enlaces desde la web pública. Se llega desde el panel, en **Rifa**, o escribiendo la dirección. Pide el mismo correo y contraseña del panel cada vez que se abre en una pestaña nueva, aunque el panel ya esté abierto. La sesión termina al cerrar la pestaña o con **Salir**.
- **Práctica:** agrega `?demo=1` a cualquiera de las dos direcciones. Los tickets son de ejemplo y se guardan solo en tu navegador.

## Instalación (una sola vez)

1. En Supabase abre **SQL Editor**, crea una consulta nueva, pega todo `supabase/sql/04_rifa.sql` y toca **Run**. Debe decir "Success. No rows returned". Usa las tablas del sistema de asesorías, así que `01_estructura.sql` ya debe estar ejecutado.
2. Sube al repositorio los archivos de esta carpeta, respetando sus rutas.
3. Entra a `rifa-equipo.html`, genera un ticket de prueba y escanéalo con tu celular. Después cámbialo a **Anulado**: su número no se vuelve a usar.

## Uso del equipo

- **Generar:** llena los datos de la venta. El QR se crea solo. El número propuesto es el que sigue al mayor del correlativo del promotor (Junior desde 10001, Sheyla desde 20001) y se puede cambiar. Nunca se repite, aunque dos personas generen a la vez.
- **Importar:** copia las filas de tu hoja de ventas y pégalas. Cada fila se vuelve un ticket con su QR y conserva su orden. Si vuelves a pegar la hoja completa, solo entran las filas nuevas. Una fila sin transferencia queda como pago pendiente. Si la hoja dice solo "Sheyla" y hay una única Sheyla en el equipo, se guarda su nombre completo.
- **Área:** no se escribe. Se guarda sola según el promotor, con lo que dice la pestaña Promotores.
- **Promotores (solo coordinación):** el primer número y el área de cada integrante activo. Los cambios valen para los tickets nuevos. Necesita ejecutar una vez `supabase/sql/06_rifa_promotores.sql`.
- **Copiar:** copia la imagen del ticket o del QR para pegarla en el chat. Al generar varios se pueden marcar y copiar juntos, hasta 12, en una sola imagen.
- **Enviar por WhatsApp:** en computadora va directo a WhatsApp Web, en celular abre la app. Lleva el mensaje listo y un enlace con todos los tickets de esa compra.
- **Base de datos:** tiene las mismas columnas de tu hoja, más el estado. Busca, corrige datos, cambia el estado (pagado, pendiente, anulado), descarga el ticket o el QR y exporta a Excel.
- **Corregir el número (solo coordinación):** con el lápiz de cada fila. El QR no cambia, pero hay que reenviar la imagen porque la anterior muestra el número viejo. También necesita `05_rifa_eliminar.sql`.
- **Eliminar (solo coordinación):** marca las filas y confirma. Se borran para siempre. Necesita ejecutar una vez `supabase/sql/05_rifa_eliminar.sql`. Un ticket ganador no se puede eliminar. Si solo quieres dejarlo sin efecto, usa **Anulado**.
- **Evento (solo coordinación):** fecha, hora, aporte y números ganadores. Un ganador debe ser un ticket pagado. El cambio se ve en la web y en los tickets que se abran desde ese momento. Las imágenes ya descargadas no cambian.

## Quién puede generar tickets

Solo integrantes activos con cuenta en el panel. La base de datos rechaza a cualquier otra persona, aunque conozca la dirección de la página. Un comprador solo puede buscar.

Para dar acceso a un promotor nuevo: panel, **Equipo**, **Agregar integrante**. Desmarca "Asesor" y "Aparece en la web", guarda, vuelve a **Editar** y toca **Crear acceso al panel**. Ten en cuenta que toda cuenta activa puede ver y corregir la lista completa de compradores, con sus celulares.

Cada ticket guarda dos datos de la venta: el promotor, que se elige de la lista de integrantes activos del panel (sale marcado quien inició sesión), y la cuenta que lo registró, que no se puede cambiar.

## Qué ve cada persona

| Búsqueda | Nombre que aparece |
|---|---|
| Por número o por nombre | Corto: María G. Q. |
| Con el QR o el enlace que envía el equipo | Completo |

El WhatsApp del comprador solo lo ve el equipo.

## Próxima rifa

En Supabase, tabla `rifas`: pon `activa` en `false` a la actual y agrega una fila nueva con `activa` en `true`. Los tickets anteriores se conservan y la numeración empieza en `numero_inicial`.
