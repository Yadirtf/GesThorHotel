# ADR-0018: Estado del día de las habitaciones y tablero en vivo

- Estado: aceptada (2026-12-23, con la aprobación general para implementar el backlog).
- Historia: #81. Precisa ADR-0005, ADR-0012 y ADR-0014.

## Contexto

Recepción necesita saber qué habitación puede entregar y el ama de llaves, cuál sigue. Hoy se llaman por radio. El
estado cambia muchas veces al día, lo cambian varias personas y debe verse en los demás equipos en segundos.

## Alternativas para verlo en vivo

| Opción | Resultado |
| --- | --- |
| **Preguntar cada 20 segundos con ETag (elegida)** | Una ruta normal, con su guarda y RLS; si nada cambió, la respuesta es un 304 sin cuerpo |
| WebSocket o eventos del servidor | Conexiones abiertas por equipo, otra forma de autorizar y de cortar una sesión, y un canal entre instancias, para ganar unos segundos |
| Actualizar a mano | Se decide con datos viejos |

## Decisión

1. **Tabla propia, `estados_habitacion`.** `habitaciones.estado` dice si está en el inventario; esta, cómo está hoy.
   Son dos preguntas distintas y las cambian personas distintas.
2. **Sin fila es «sucia».** Nadie afirma una limpieza que no vio. Reactivar una habitación borra lo que se sabía de ella.
3. **De cualquier estado se pasa a cualquiera**, porque deshacer lo necesita. El permiso depende de cómo quede:
   `estados.gestionar` (verlas, sucia y fuera de servicio), `estados.limpiar` y `estados.inspeccionar`. Recepción no
   inspecciona; mantenimiento solo gestiona; el contador no entra.
4. **Quien marca dice qué veía.** Si ya es otro, la API responde 409 y la persona decide de nuevo. Repetir el mismo
   cambio no hace nada: un reintento es seguro.
5. **Fuera de servicio no se vende hoy**, ni para la noche de quien llega pasada la medianoche. Desde mañana sí: nadie
   sabe aún cuánto dura el arreglo, y bloquear fechas es de #24. No toca lo ya vendido.
6. **El tablero se detiene** con la pestaña oculta, y si nadie toca la pantalla en 30 minutos.
7. **Consultarlo no cuenta como uso** en un dispositivo compartido: la ruta lleva `@SinContarUso()`. Si contara, el
   tablero abierto mantendría viva una sesión que nadie usa. Ninguna ruta que cambie algo puede llevarlo.
8. **La API no dice quién marcó ni cuándo.** Eso está en la actividad, que solo ve el dueño (ADR-0016).

## Consecuencias

- Un cambio tarda hasta 20 segundos en verse en otro equipo. Marcar sobre lo viejo no pisa nada (punto 4).
- El costo crece con los equipos que tengan la pantalla abierta: 3 consultas por minuto cada uno, con tope de 60 por cuenta.
- El ETag ahorra el envío, no la consulta a la base.
- #98 (check-out) deberá dejar la habitación «sucia», y #88 (asignar) avisar si está fuera de servicio.
