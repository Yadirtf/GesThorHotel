# ADR-0034: Lo que paga una empresa baja su deuda en la sede y entra a la caja

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Historia:** #101
- Precisa ADR-0030 (qué suma el arqueo) y ADR-0033 (cuánto debe una empresa).

## Contexto

La empresa paga después, casi siempre varias reservas juntas y a veces reteniendo impuestos. Hay que saber cuánto falta, y ese dinero
tiene que cuadrar con la caja de quien lo recibió.

## Opciones

|       | Opción                                                       | A favor                                   | En contra                                                                                       |
| ----- | ------------------------------------------------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A     | Anotar el pago en `movimientos_folio`, reserva por reserva   | La caja ya lo suma                        | Habría que repartir cada transferencia entre reservas que ya están en cero                      |
| B     | Cubrir siempre la cuenta más antigua                         | Dice cuáles están pagadas                 | Si la empresa no acepta una vieja y paga las demás, esa figura pagada y ya no se puede deshacer |
| **C** | **Una tabla propia que baja la deuda de la sede, sin repartir** | **Un pago es un renglón, como en el banco** | **No se puede decir «esta reserva está pagada»**                                                |

## Decisión

1. **`pagos_compania` solo se agrega.** Trae por dónde entró el dinero o qué impuesto retuvo la empresa, nunca los dos. Se anula
   completo, una vez y con un motivo de lista.
2. **El dinero entra a la caja abierta de quien lo recibe** (ADR-0030) y el arqueo suma las dos tablas. La base pone la caja, la hora y
   el autor. Una retención no entra a ninguna caja.
3. **La deuda tiene una sola definición,** la vista `deudas_compania`: lo pasado menos lo pagado. De ahí leen el tope, el estado de
   cuenta, archivar una empresa y desactivar una sede.
4. **Cada pago cubre lo de su sede.** En ninguna queda saldo a favor de la empresa: lo exige la base, con la empresa bloqueada.
5. **Anular un pago lo saca de la caja que lo recibió,** aunque ya esté cerrada: ese cierre no cambia y se ve lo que se anuló después.
   Pide `folios.anular_pagos`, y lo de la propia caja `folios.anular_propios`. No se puede en una sede apagada, que quedaría con
   una deuda que nadie cobra.
6. **Un traslado se deshace solo si su valor cabe en lo que la empresa debe hoy en esa sede.** Si no, primero se anula el pago.
7. **Una empresa archivada no puede volver a deber:** para anular un pago suyo hay que reactivarla.
8. **Lo retenido no pasa del 15 %** de lo que se le ha pasado en la sede, ni al anotarlo ni al deshacer una cuenta. Las tres
   retenciones juntas no llegan a tanto: más que eso es un error al escribir o una deuda borrada sin que entre dinero.
9. **Anotar y anular van en una transacción** con el turno de las cuentas y las cajas de la sede, y con la empresa bloqueada
   (ADR-0014): ninguna caja se cierra a mitad de un pago.
10. **Lo anota quien tiene `cartera.cobrar`,** dueño y administrador. Recepción no, porque tendría que ver cuánto debe cada empresa.

## Consecuencias

- Sale en dos partes: primero lo que lee la tabla y después lo que la escribe. Si una instancia anterior cerrara una caja con un pago de
  empresa adentro, guardaría un esperado falso, y un cierre no se corrige. Con pagos guardados no se vuelve a una versión anterior a
  la primera parte.
- Riesgo aceptado: dentro del 15 %, que se mide sobre toda la historia, una retención falsa puede tapar efectivo; quien la anotó la
  puede anular; y el efectivo se puede anotar como transferencia. Todo queda en Actividad con su autor. Los informes (#110) deben
  mostrar las retenciones por empresa y autor, para cotejarlas con los certificados, y conciliar por forma de pago con el banco.
- Una transferencia que cubre dos sedes se anota en cada una.
- No hay anticipos, descuentos ni deudas perdidas. Si la empresa pagó todo y después aparece un consumo mal cobrado, se resuelve con
  la nota crédito (#108).
