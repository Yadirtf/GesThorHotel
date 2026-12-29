# ADR-0035: El check-out es una salida que se anota, y desde ahí los cargos no cambian

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Historia:** #102
- Precisa ADR-0024 (consumos), ADR-0028 (cuentas), ADR-0029 (devoluciones), ADR-0031 (punto 2) y ADR-0033.

## Contexto

Cuando el huésped se va, su cuenta tiene que estar en cero, la habitación queda por limpiar y la factura (#107) necesita saber que ya
nada va a cambiar. También hay errores: se cierra la reserva que no era, o aparece un consumo a última hora.

## Opciones

|       | Opción                                                   | A favor                                                         | En contra                                                                |
| ----- | -------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A     | Marcar la reserva como terminada                         | Una columna                                                     | Deshacerlo borra que pasó, y un reintento no se distingue de otro cierre |
| B     | Cerrar solo, al pasar la fecha                           | Nadie olvida nada                                               | Deja ir a quien debe y dice que se fue quien sigue adentro               |
| **C** | **Una tabla que solo se agrega, y la estadía la señala** | **Igual que la llegada (ADR-0031): se deshace y queda anotado** | **Una tabla más**                                                        |

## Decisión

1. **`salidas` solo se agrega** y `estadias.salida_id` señala la vigente. Deshacer suelta la señal; la fila queda. El id lo genera la
   app: repetirlo responde lo mismo, y uno ya deshecho se rechaza.
2. **Cada cuenta en cero.** Lo que sobra en una no paga lo que falta en otra: lo que falta se paga o se pasa a la empresa, y lo que
   sobra se devuelve antes. En un grupo, cada reserva sale por su lado.
3. **Con check-in y desde el día de salida.** Irse antes cambia lo que se cobra: es otra entrega de #102. Si nadie anotó la llegada
   de quien ya se fue, se anota diciendo que «ya estaba alojado», hasta siete días después de la salida, como «No llegó». Esa llegada
   se deshace como cualquiera, con el plazo contado desde que se anotó: si no, un error dejaría debiendo todo a quien no vino.
4. **Después del check-out los cargos no cambian:** ni consumos, ni anularlos, ni dividir la cuenta; tampoco las fechas, la habitación
   ni la llegada, ni a nombre de quién quedó. El dinero sí se corrige con las reglas de siempre: un pago mal anotado se anula y se vuelve a registrar.
5. **Deshacerlo pide contraseña y un motivo de lista.** Recepción, durante una hora; dueño y administrador
   (`reservas.deshacer_llegada`), hasta el final del día siguiente. No se puede si quien sigue ya está en la habitación.
6. **La habitación queda sucia en la misma transacción,** también al deshacer. Si el check-out se anota tarde y ya hay otra persona
   adentro, o ya la limpiaron, no se toca.
7. **La orquesta `folios`,** que es quien sabe si la cuenta está en cero. `reservas` le presta `CIERRE_DE_ESTADIA` sobre la transacción
   abierta. Orden de bloqueo: turno de la cuenta, turno de ventas, fila de la habitación; así no entra un consumo mientras se cierra.
8. **La base impide** señalar una salida de otra reserva, salir sin llegada o antes del día, y cambiar una estadía cerrada. Que la
   cuenta esté en cero lo cuidan los turnos, no la base: el saldo se calcula (ADR-0024).
9. **Con PIN se hace y no se deshace,** y solo el día de salida: no recibe dinero, comprueba que no falte.
10. **El evento `folios.estadia-cerrada`** dice reserva, número, salida y habitación; ni huésped, ni empresa, ni valores.

## Consecuencias

- #107 vuelve a leer la cuenta al facturar, recoge también las reservas que salieron antes de publicarse, y no factura una salida que
  todavía se puede deshacer, o impide deshacerla si ya facturó.
- Una reserva anterior sin check-in no tiene check-out: no estorba, porque nada lo exige para terminar.
- Riesgo aceptado: al anular un pago después del check-out la cuenta vuelve a deber y la persona ya no está. Es de quien puede anular
  pagos y queda en Actividad.
- Riesgo aceptado: deshacer y volver a hacer un check-out abre otra hora para recepción. Cada vuelta queda en Actividad, y mientras está
  deshecho rigen las reglas de siempre: anular lo pagado o devolver dinero no es de recepción.
- Vuelta atrás: la API anterior dejaría cargar consumos a quien ya salió. Se corrige hacia adelante, y las pantallas salen cuando ya no
  quede una instancia anterior a esta.
