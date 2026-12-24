# ADR-0029: Devolver dinero es un pago en contra que no anula a nadie

- **Estado:** Aceptada
- **Fecha:** 2026-12-24
- **Historia:** #236
- Precisa ADR-0024 (puntos 2, 11, 13 y 14) y ADR-0028 (el tope es el de cada cuenta).

## Contexto

Quitar noches, cancelar o anular un consumo ya pagado deja saldo a favor del huésped. El hotel le entrega ese dinero y no tenía dónde
anotarlo: la cuenta quedaba a favor para siempre y el cierre de caja (#97) no cuadraría.

## Opciones

|       | Opción                                         | A favor                                                                                        | En contra                                                                                |
| ----- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A     | Un tipo nuevo de movimiento, `devolucion`      | Se lee directo                                                                                 | La versión anterior de la API no lo conoce: mostraría mal el saldo durante el despliegue |
| B     | Anular el pago original                        | No hay nada nuevo                                                                              | Borra de la cuenta un dinero que sí entró, y no sirve para devolver una parte            |
| **C** | **Un pago con monto negativo, sin `anula_id`** | **Todas las sumas ya quedan bien, también las de la versión anterior y las de caja por medio** | **Qué es cada renglón se deduce del signo**                                              |

## Decisión

1. **La clase de un renglón se deduce en un solo sitio del dominio:** con `anula_id` es una anulación; un pago negativo sin él, una
   devolución. La respuesta HTTP no cambia de forma.
2. **No se devuelve más de lo que esa cuenta tiene a favor.** El pedido dice cuánto se vio a favor: si ya no es eso, 409 y nada se
   guarda. Lo que una cuenta tiene a favor no depende de lo que otra deba.
3. **Antes del día de entrada la anota quien lleva la cuenta** (`folios.gestionar`). Desde ese día, o si otra cuenta de la reserva
   debe, solo quien también puede anular pagos (`folios.anular_pagos`). Siempre con contraseña, nunca con PIN.
   - Desde la entrada el huésped pudo alojarse. Cancelar su reserva, o marcar «No llegó», y devolver lo que pagó sacaría dinero real
     con la caja cuadrada: el arqueo (#97) no lo vería.
   - Si otra cuenta debe, lo que una tiene a favor es más que lo que la reserva entera tiene a favor.
4. **Se puede en cualquier reserva,** también cancelada o terminada: es cuando más pasa.
5. **Se anula como un pago:** misma ruta, permiso `folios.anular_pagos` y completa. Anularla no recupera el dinero.
6. **Un pago ya devuelto se puede anular.** La cuenta queda debiendo lo devuelto, que es lo cierto si ese pago nunca entró.
7. **La app no envía dinero:** solo anota lo que ya se entregó, y lo dice antes de confirmar.
8. **«Sin anticipo» sigue igual:** si lo pagado menos lo devuelto queda en cero, la reserva vuelve a la lista. Con una sola cuenta no pasa,
   porque siempre hay algo cargado; sí al anular después el pago que la cubría.
9. **Tope propio de 100 devoluciones por reserva,** para que una cuenta llena de pagos todavía pueda devolver. Con anulaciones, una
   cuenta llega hasta 1.200 renglones.

## Consecuencias

- La base ya no exige que un pago negativo anule a otro: una devolución mayor a lo que hay a favor la frena la aplicación, bajo los
  turnos de `folios` y `reservas`, igual que un pago mayor al saldo. Un consumo negativo sigue obligado a anular a otro.
- El cierre de caja (#97) suma los pagos por medio y las devoluciones ya restan.
- Riesgo aceptado: antes de la entrada, recepción puede cancelar y anotar una devolución que no hizo. El huésped lo descubre al llegar,
  y los dos pasos quedan en la actividad. Con el check-in (#98) se sabrá quién se alojó, y el punto 3 se puede afinar.
- Riesgo aceptado: un administrador puede devolver solo. Es el mismo que ya puede anular pagos (ADR-0024).
- Durante el despliegue, o si se vuelve a la API anterior, anular una devolución deja bien el saldo, pero la actividad dice «pago
  anulado» con el valor en negativo. Esa versión también cuenta las devoluciones en el tope de pagos.
- Lo ya facturado que se devuelve necesita nota crédito (#108).
