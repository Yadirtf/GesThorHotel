# ADR-0036: Quien se va antes paga las noches que durmió, y las demás se quitan de su reserva

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Historia:** #102
- Precisa ADR-0017 (cancelar), ADR-0031 (punto 6), ADR-0033 (punto 4) y ADR-0035 (puntos 3, 8 y 9).

## Contexto

Un huésped reservó cuatro noches y se va después de dos. El dueño del producto decidió (2026-12-29) que las noches que no durmió no se
cobran y vuelven a quedar libres para vender. Hasta ahora, con el check-in hecho, la estadía solo se podía alargar.

## Opciones

|       | Opción                                                        | A favor                                                       | En contra                                                             |
| ----- | ------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| A     | Un descuento en la cuenta, sin tocar la estadía               | No cambia las fechas                                          | Las noches siguen ocupadas, y el informe de ocupación miente          |
| B     | Que el check-out las quite solo                               | Un paso menos                                                 | Baja lo que se debe en el mismo toque que comprueba que no se deba    |
| **C** | **Acortar la estadía, y después cobrar o devolver y salir**   | **El huésped ve su total antes de pagar; el check-out no cambia** | **Dos pasos**                                                     |

## Decisión

1. **Se acorta la estadía hasta hoy** y se borran sus noches desde ese día. No son cargos: son el precio de lo reservado, como al
   cambiar fechas. Lo que queda conserva el precio con que se vendió, también en un plan no reembolsable. Queda en Actividad.
2. **La primera noche se paga siempre.** Quien llega y se va el mismo día paga esa noche, y puede hacer el check-out ese día. Con la
   llegada tardía se cuenta la noche en que llegó, y se pagan las anteriores, en que se le guardó la habitación.
3. **Una noche que ya pasó no se quita,** aunque nadie anotara a tiempo que se fue.
4. **El pedido lleva la fecha y el total que se le dijeron al huésped, y la versión de la estadía.** Si algo cambió, no se quita nada. Repetirlo no quita más
   ni deja otro aviso.
5. **Lo que ya debe una empresa no baja:** primero se deshace el traslado, que es de quien puede anular pagos.
6. **La hace recepción, con contraseña.** Baja lo que se cobra, así que no con PIN. No mira la estancia mínima: eso es de la venta.
7. **No tiene un deshacer.** Si fue un error se alarga desde el calendario, si la habitación sigue libre, a la tarifa de hoy.
   Mientras le falten noches, la llegada no se deshace (`estadias.salida_reservada`, que escribe la base): si no, llegar, irse antes,
   deshacer y cancelar cobraría el 20 % de una noche y no el de todas, lo que ya se impide al cambiar fechas.
8. **La orquesta `folios`,** con los mismos turnos del check-out. La base impide bajar de hoy, de la primera noche, sin llegada o con un
   traslado vigente.

## Consecuencias

- Riesgo aceptado: alguien de recepción puede acortar la estadía de quien sigue adentro y quedarse con la diferencia. Queda en Actividad con el
  antes y el después. Lo limitan dos reglas: devolver dinero no es de recepción, y a esa habitación no entra otra persona sin su check-out.
- Si se quitaron noches a la reserva equivocada y ya se vendieron, no se puede deshacer su llegada: lo resuelve quien administra. Es raro,
  y se prefiere a perder el dinero.
- Falta avisarle al dueño de quien se quedó después de su salida sin check-out: va con «Salían ayer».
- La salida de quien se fue el mismo día en que llegó es mañana: no cuenta en lo que hay que limpiar ese día.
- El informe de ocupación (#109) lee las noches que quedaron.
