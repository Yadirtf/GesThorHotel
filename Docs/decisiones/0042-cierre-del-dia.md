# ADR-0042: Cerrar el día es revisarlo, y no detiene al hotel

- **Estado:** Aceptada
- **Fecha:** 2026-12-30
- **Historia:** #109
- Precisa ADR-0014 (pares de módulos), ADR-0017 (punto 13), ADR-0024, ADR-0025 y ADR-0030.

## Contexto

Al terminar la noche alguien debe dejar en orden lo que pasó: quién no llegó, quién se fue sin check-out y qué cajas siguen
abiertas. En un hotel pequeño nadie garantiza que eso ocurra todas las noches, ni a la misma hora.

## Opciones

|     | Opción                                                  | A favor                                | En contra                                                             |
| --- | ------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------- |
| A   | Todo «hoy» sale del cierre                              | Es lo que hacen los sistemas grandes   | Si nadie cierra, no se vende, no se recibe y no se cobra bien         |
| B   | Se cierra solo a las 5:00 a. m.                         | Nadie tiene que acordarse              | Cobraría «No llegó» a quien sí llegó y a quien nadie le anotó la llegada |
| C   | Una persona revisa y cierra; el hotel sigue con el calendario | Nada se detiene y cada cobro lo decide alguien | «Cerrado» quiere decir revisado, no intocable                         |

## Decisión

Opción C.

1. **La fecha hotelera** de una sede es su primer día sin cerrar. No se guarda: es el último cerrado más uno. Solo avanza al
   cerrar. Vender, recibir, despedir y limpiar siguen con el calendario y con `nocheDe`.
2. **Un día se puede cerrar** cuando su noche terminó: desde las 5:00 a. m. del siguiente.
3. **Nada queda prohibido** sobre un día cerrado, y un cierre no se reabre ni se reescribe.
4. **Nada impide cerrar.** Se muestran las llegadas sin resolver, las salidas sin check-out y las cajas que ya estaban
   abiertas al terminar el último día. De las cajas se dice de quién son y desde cuándo, también a recepción, que sin esto
   solo ve la suya (excepción a ADR-0030): hay que saber a quién avisarle. Nunca cuánto tienen.
5. **«No llegó» se confirma reserva por reserva**, sin nada marcado de antemano y con el cobro a la vista. Lo que no se marca
   queda pendiente, y se puede marcar hasta siete días después de la entrada. Después se sigue mostrando mientras se pueda
   anotar que sí llegó. Se avisa si la cuenta tiene consumos, pagos desde el día de la entrada o un check-in deshecho: quizá
   sí llegó. Si esas señales aparecen después de mirar, no se cierra; si se confirma con ellas, Actividad lo dice.
6. **Cada marca lleva `penalidadVista`**, con las mismas reglas y el mismo guardado de marcar una sola (ADR-0017).
7. **Varios días juntos**, sin saltos y hasta 366 por pedido. Quien nunca ha cerrado empieza por la última noche.
8. **Solo se guarda lo que después no se podría saber**: cuántas habitaciones activas había. Las usará el informe de
   ocupación (#110). Noches, pagos y cajas se leen de donde ya están.
9. **Siempre con contraseña**, con el permiso de reservas: también recepción, que es quien trabaja de noche.
10. **Todo o nada**, con el turno del cierre y después el de reservas. Repetir el mismo pedido termina bien sin cambiar nada,
    salvo que alguna marca no se hubiera aplicado: entonces se dice.

El «cargo automático de noches» de la historia ya existe: las noches están en la cuenta desde que se vende (ADR-0024), y el
cierre no crea cargos.

### Pares de módulos que comparten transacción

- `cierre-dia` → `reservas` (`PendientesDelDia`): toma su turno, lee lo pendiente y marca a quienes no llegaron.
- `cierre-dia` → `folios` (`CuentasParaElCierre`): solo lee.
- `cierre-dia` → `habitaciones` (`HabitacionesVendibles`): solo lee.

Marcar en una transacción y cerrar en otra podría dejar un cobro hecho sobre un día que nadie cerró.

## Consecuencias

- Las cifras de un día cerrado pueden cambiar después: una estadía alargada, un consumo anulado. Los informes (#110) deben
  decir qué días no se han cerrado.
- Los días que se cierran juntos llevan las habitaciones de ese momento.
- Riesgo aceptado: alguien puede confirmar «No llegó» de quien sí llegó. No se deshace, y queda a su nombre en Actividad. Anular antes
  el consumo quita el aviso, pero la anulación también queda allí.
- ADR-0025 esperaba que esto corrigiera el reparto de limpieza entre la medianoche y las 5:00 a. m. No lo hace: va aparte, con
  `nocheDe`.
- El informe nocturno (#115) puede partir del evento `cierre.dia-cerrado`.
