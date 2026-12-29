# ADR-0033: Lo que una empresa le debe al hotel es un traslado, no un pago

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Historia:** #101
- Precisa ADR-0014 (punto 4), ADR-0024 (el saldo), ADR-0026 (puntos 5 y 6), ADR-0028, ADR-0029 y ADR-0031 (deshacer la llegada).

## Contexto

Quien se hospeda por una empresa con crédito sale sin pagar. Su cuenta tiene que quedar en cero, porque a él no se le cobra más, y el
hotel tiene que saber cuánto le debe esa empresa, en qué reservas y sin pasar su tope.

## Opciones

|       | Opción                                          | A favor                                                    | En contra                                                                                              |
| ----- | ----------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A     | Un pago con otra forma de pago, «empresa»       | No hay tabla nueva                                         | La caja (ADR-0030) contaría dinero que no entró, y la app abierta no conoce esa forma y no muestra nada |
| B     | Guardar un saldo por empresa                    | Se lee directo                                             | Un número que se puede desviar de sus renglones: contradice ADR-0024                                   |
| **C** | **Una tabla propia que solo se agrega, y suma** | **No toca la caja; la deuda sale de sus propios renglones** | **El saldo de la cuenta resta una cosa más**                                                           |

## Decisión

1. **`traslados_folio` solo se agrega.** Cada renglón dice reserva, cuenta, empresa, valor y los días de plazo que tenía ese día. Un
   error se deshace con su inverso y un motivo de lista; repetir el pedido ya deshecho se rechaza. La base anota quién lo hizo. El saldo de una cuenta es cargos menos pagos menos traslados.
2. **Pasa todo lo que falta de una cuenta,** nunca una parte: para eso se divide (ADR-0028). El pedido dice cuánto se vio; si ya no es
   eso, 409. Si después aparece otro consumo, se pasa aparte, a la misma empresa.
3. **La empresa es la de la reserva o la de su grupo.** Si no viene por ninguna, la elige solo quien puede anular pagos
   (`folios.anular_pagos`): decidir a quién se le cobra no es de recepción. Una vez elegida, lo que siga en esa cuenta va a la misma.
   Si el huésped retiró su permiso (ADR-0026, punto 13), se dice que hay empresa y si tiene plazo, no cuál; se le puede pasar sin verla.
   Nombrar una en ese caso se rechaza siempre igual, aunque sea la correcta: si no, probándolas todas se sabría cuál es.
4. **Solo cuando lo que debe ya no puede bajar:** con el check-in hecho, cancelada, o cuando pasó el plazo para marcar «No llegó» o
   corregir la llegada. Antes, cancelar o quitar noches dejaría a la empresa debiendo de más.
5. **Mientras la empresa la deba,** no se le quita nada de lo que ya se le pasó: ni anular o repartir un consumo anterior al traslado, ni
   anular una devolución anterior, ni deshacer el check-in. Primero se deshace el traslado, que es de `folios.anular_pagos`. Lo
   posterior sí se anula y se reparte, y lo que sobre es dinero del huésped: se le devuelve como siempre (ADR-0029). La regla mira la
   fecha y no el saldo, porque un consumo nuevo del mismo valor taparía el hueco.
6. **El tope vale para todas las sedes.** `deuda_de_compania` suma también las que quien pregunta no ve, y de ellas solo sale el total.
   La empresa se bloquea antes de sumar: dos sedes a la vez no lo pasan. Llegar justo al tope se vale. El error no dice cifras.
7. **No se archiva una empresa que debe, ni se desactiva una sede a la que le deben.** Lo exige la base, igual que no deshacer el
   check-in.
8. **El plazo y el tope los pone solo el dueño** (`companias.fiar`): valen para toda la cadena y desde ahora mueven deudas. El
   administrador maneja todo lo demás de una empresa.
9. **Ver lo que deben es `cartera.ver`:** dueño, administrador y contador, solo en las sedes donde su rol lo permite. El estado de
   cuenta nombra reservas por su número y fechas, sin quién se alojó, y dice quién del equipo pasó y deshizo cada una. Los eventos tampoco lo dicen.
10. **Orden de bloqueo:** turno de folios, turno de ventas de la sede, empresa. Nunca al revés.
11. **Con PIN, nada:** ni pasar, ni deshacer, ni ver la empresa.

## Consecuencias

- El tope de crédito, que solo era un dato (ADR-0026), empieza a frenar.
- Un tope que baja no toca lo que ya se debe: solo impide pasar más.
- Falta anotar lo que la empresa paga: será otra tabla, por la caja de quien lo recibe, y la restará `deuda_de_compania`.
- No se dice cuándo vence: el plazo corre desde la factura (#107), que aún no existe. Por eso se guarda.
- Riesgo aceptado: recepción puede deducir que una empresa llegó a su tope, porque no le deja pasar la cuenta. No ve cuánto.
- Una cuenta en cero al salir (#102) puede estarlo porque pagó o porque la debe una empresa.
- Riesgo aceptado: con PIN se ve cuánto de la cuenta pasó a una empresa (`totales.trasladado`), no a cuál.
- Riesgo aceptado: el número de reserva le permite a dueño y administrador, que ya ven las dos cosas, relacionar empresa y huésped.
- Riesgo aceptado: alguien de recepción puede cobrar en efectivo sin anotarlo y pasar esa cuenta a la empresa. Lo descubre la empresa
  al cobrarle; por eso el estado de cuenta dice quién la pasó.
- Vuelta atrás: la API anterior no resta los traslados y cobraría dos veces. Se corrige hacia adelante, y las pantallas salen cuando
  ya no quede una instancia anterior a esta.
- La salida anticipada (#102) baja lo que se debe con el check-in hecho: debe revisar el punto 4.
- Al anotar los pagos de la empresa: una sola definición de la deuda en la base, cada pago cubre solo su sede y no se deshace lo ya pagado.
