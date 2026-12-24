# ADR-0024: La cuenta de la reserva se calcula, y lo anotado solo se agrega

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #86, #87 y #94
- Precisa ADR-0012 (qué se abre con PIN), ADR-0014 (par nuevo) y ADR-0017 (cobro por cancelar).

## Contexto

La #86 pide ver cuánto debe un huésped, cargarle consumos y registrar sus pagos. El hospedaje ya vive en `noches_reserva`, y el
cobro por cancelar en `cancelaciones`. Los dos cambian después de vender: la reserva se mueve, se alarga o se cancela.

## Opciones

|       | Opción                                                          | A favor                                                            | En contra                                                                  |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| A     | Copiar cada noche como un cargo del folio                       | Una sola tabla que sumar                                           | Dos sitios con el mismo dato: mover o cancelar obligaría a corregir cargos |
| B     | Guardar el saldo y actualizarlo                                 | Se lee rápido                                                      | Un saldo guardado se puede dañar, y nadie sabría cuál es el bueno          |
| **C** | **Calcular desde las noches, la cancelación y los movimientos** | **Un dato, un sitio; mover la reserva deja la cuenta al día sola** | **Se suma en cada lectura (hasta 366 noches y 500 movimientos)**           |

## Decisión

1. **El módulo `folios` depende de `reservas`, nunca al revés.** Lee por el puerto `CuentaDeReserva`. No hay tabla de folios:
   cada reserva tiene una cuenta. Separarla por quien paga es la #96.
2. **`movimientos_folio` solo admite agregar.** Ni la aplicación puede cambiar o borrar un renglón (permisos y RLS). Un error se
   anula con su inverso (#87).
3. **Saldo = hospedaje (o cobro por cancelar) + consumos − pagos.** Nunca se guarda. Negativo es a favor del huésped.
4. **El cobro por cancelar nunca pasa del 20 %** del total, aunque se haya guardado más (ADR-0017).
5. **Anotar toma dos turnos por sede, siempre en este orden:** `folios` y luego `reservas`. Así un pago no se cruza con otro ni con una
   cancelación. Bloquear filas no sirve: lo que falta por ver son filas nuevas.
6. **Repetir no cobra dos veces.** La app genera el id del movimiento. El mismo id con el mismo contenido responde igual; con otro, 409.
7. **El pago dice qué saldo se vio.** Si ya no es ese, no se guarda y se muestra el nuevo. Tampoco se acepta más de lo que falta.
8. **Con PIN se ve la cuenta y se agregan consumos; un pago pide la contraseña** (ADR-0012: con PIN, nunca caja).
   Con PIN, hasta el día de la salida. Marcar «No llegó» también pide la contraseña: cambia el hospedaje por un cobro menor.
9. **Consumos desde el día de entrada hasta el siguiente a la salida,** en reservas en pie. Los pagos se reciben siempre: un anticipo
   llega antes, y el cobro por cancelar, después.
10. **La actividad guarda el valor y el medio, no el concepto:** lo escribe una persona y puede traer datos del huésped.
11. **Anular es agregar el mismo renglón en contra** (#87): mismo tipo, concepto y medio, monto negativo, `anula_id` y motivo. No es un
    tipo nuevo, para que la versión anterior de la API siga sumando bien durante el despliegue. Se anula completo y una sola vez, y una
    anulación no se anula: lo garantiza la base, no solo la aplicación.
12. **Se puede anular siempre:** en una cuenta llena, en una reserva cancelada o que ya terminó. El motivo es de una lista, porque va a la
    actividad. La llave es el renglón: repetir el pedido responde igual, y con otro motivo dice que ya estaba anulado.
13. **Un consumo lo anula quien lleva la cuenta; un pago, el dueño o el administrador** (`folios.anular_pagos`). También ellos si
    quitar el consumo deja saldo a favor o si la cuenta ya no admite consumos: eso justificaría sacar dinero de la caja. Ninguno
    con PIN. Anular un pago no devuelve dinero (#236).
14. **«Sin anticipo» se calcula, no se guarda** (#94). Es una reserva en pie que entra hoy o después, sin ningún pago vigente en su
    cuenta ni en la de otra reserva en pie de su grupo, y que no viene por una empresa a la que el hotel le fía. Cualquier monto la
    quita: cuánto pedir lo decide quien atiende. Anular el pago, o cancelar la reserva que lo tenía, la vuelve a marcar.
15. **La lista de sin anticipo se lee con contraseña y con `folios.gestionar`,** hasta 200 y con «hay más». Vive en `folios`, que ya
    depende de `reservas`: la pantalla de Reservas la recibe desde la ruta.
16. **No decide nada sobre quedarse con un anticipo.** Al cancelar, lo pagado de más queda a favor del huésped (punto 3), y solo se
    cobra lo de ADR-0017.

## Consecuencias

- Las reservas anteriores a esta historia aparecen debiendo todo: sus pagos nunca se registraron.
- Quitar noches ya pagadas deja saldo a favor. Devolver el dinero es un pago en contra (ADR-0029).
- El cierre del día (#109) no debe crear cargos por noche: ya están en la cuenta.
- El valor de un consumo incluye impuestos. Separarlos es de la factura (#107, #108).
- Topes: 400 consumos y 100 pagos por reserva, para que la suma tenga límite. Las anulaciones no cuentan. Con las
  devoluciones, hasta 1.200 renglones (ADR-0029).
- Lo que ya se facturó no se anula aquí: se corrige con nota crédito (#108). Anular un pago de una caja cerrada lo decide la #97.
- Un administrador que también cobra puede anular lo que él mismo recibió. Lo frena la actividad, que solo ve el dueño; pedir que
  sea otra persona, y guardar quién anotó cada renglón, se decide con el cierre de caja (#97).
- Un consumo anulado cuando la cuenta ya no los admite no se puede volver a anotar: la app lo avisa antes de confirmar.
