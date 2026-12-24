# ADR-0027: Reservas de grupo

- **Estado:** aceptada
- **Fecha:** 2026-12-24
- **Historia:** #93

## Contexto

Eventos y agencias piden varias habitaciones en una llamada, con una persona que responde por todas. El ADR-0017 ya fijó que una reserva es una habitación.

## Decisión

1. **Un grupo une reservas normales** con `reservas.grupo_id`. Cada una conserva su precio, plan, política, cancelación, cuenta y lugar en el calendario. No hay un segundo tipo de venta.
2. **El responsable es un huésped y va en `grupos`**, no en cada reserva: no se hospeda en todas. Puede faltar si no autoriza el uso de sus datos (ADR-0015): negarse no impide reservar. El grupo se nombra entonces por su número, consecutivo por sede.
3. **Sin nombre libre del grupo.** «Matrimonio Pérez» sería un dato personal sin autorización.
4. **Todo o nada.** Se venden de 1 a 20 habitaciones por envío, de varios tipos y con las mismas fechas y plan. Si no alcanzan, no se vende ninguna y la respuesta dice cuántas quedan. Un grupo tiene hasta 100 reservas en pie. En cada envío, las de un mismo tipo llevan las mismas personas: las distintas se agregan después.
5. **Mismo turno de las ventas.** Las habitaciones de todos los tipos se retienen en una sola sentencia y por id, para que dos ventas nunca las tomen en orden contrario.
6. **Repetir no vende dos veces.** La app genera los ids del grupo y de cada reserva. Un pedido cuyas habitaciones ya están todas en el grupo, con los mismos datos, no vende nada y devuelve el grupo; con esos ids y otros datos se rechaza.
7. **El responsable y el grupo no se cambian ni se borran:** son lo que se vendió junto. Las reservas se cancelan una por una.
8. **Agregar habitaciones usa los datos del responsable.** Si retiró su autorización no se le vende más a su nombre (ADR-0017, punto 6): las nuevas van en otro grupo.
9. **Vender un grupo pide la contraseña.** Con PIN se ve uno que no ha terminado, sin lo cancelado.

## Consecuencias

- Cuentas, llegadas, limpieza y cancelaciones no cambian.
- La lista muestra los 50 grupos que llegan primero, sin más páginas: a los demás se llega por sus reservas o el calendario.
- La fecha de hoy se lee antes de esperar el turno, como en una reserva suelta: un envío que cruza la medianoche conserva la del día en que se pidió.
- Quedan para después: apartar habitaciones con fecha límite, una empresa como responsable, la cuenta única (#96, #101) y la factura única (#113).
