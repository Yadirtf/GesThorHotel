# ADR-0037: Quien cambia de habitación sigue en la misma estadía, y se anota dónde durmió antes

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Historia:** #103
- Precisa ADR-0017 (punto 1), ADR-0025, ADR-0031 y ADR-0036.

## Contexto

Al tercer día se daña el aire y hay que pasar al huésped a otra habitación. Hasta ahora, con el check-in hecho, la estadía no
cambiaba de habitación. Reescribirla diría que siempre durmió en la nueva: limpieza no prepararía la que dejó, y la nueva
aparecería ocupada en noches en que durmió otra persona.

## Opciones

|       | Opción                                                            | A favor                                                  | En contra                                                                              |
| ----- | ----------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| A     | Partir la estadía en dos filas, como preveía ADR-0017             | Cada fila es una habitación y sus noches                 | Llegada, salida, versión, cancelación y traslado dejan de tener una sola fila que mirar |
| B     | Cancelar y vender otra reserva                                    | Nada nuevo                                               | Otra cuenta, otro número y otro check-in para la misma persona                         |
| **C** | **La misma fila pasa a la nueva, y lo que durmió antes va aparte** | **La cuenta, el check-out y las noches no cambian**      | **Quien pregunta por noches pasadas mira dos tablas**                                  |

## Decisión

1. **La estadía pasa a la nueva desde hoy** (`estadias.habitacion_desde`), y las noches de antes quedan en `habitaciones_dejadas`,
   que solo se agrega. Las dos las escribe la base con un disparador: la API no puede decir dónde durmió alguien. Para corregir se
   cambia otra vez.
2. **Quien llegó hoy no deja nada anotado,** ni la habitación del medio si cambia dos veces el mismo día: ahí no durmió.
3. **Solo con check-in, sin check-out y si duerme al menos esta noche.** Antes del check-in se mueve en el calendario. A quien se
   va hoy primero se le agrega una noche.
4. **La nueva tiene que estar lista,** como en el check-in, libre hasta que se va y con espacio para todos. La que deja queda
   sucia.
5. **El precio no cambia,** ni al subir ni al bajar de categoría: es lo vendido. Cobrar la diferencia es una decisión del negocio y,
   si se pide, irá aparte.
6. **La hace recepción, también con PIN,** con el motivo de una lista: algo no servía, lo pidió el huésped o fue un error del hotel.
   Queda en Actividad.
7. **Las dos habitaciones se retienen en una sola sentencia y en orden,** con el turno de reservas tomado: dos cambios cruzados, o uno
   y el reparto de limpieza, no se esperan entre sí.

## Consecuencias

- «Desde cuándo ocupa su habitación» es `coalesce(habitacion_desde, entrada)`. Quien lea estadías por habitación usa eso.
- Riesgos aceptados: si cambia entre la medianoche y las cinco, la noche en curso queda en la que deja; y la madrugada del día en
  que se va no se anota el cambio sin agregarle una noche.
- El informe de ocupación (#110) por habitación suma las dos tablas; el del hotel solo lee las noches.
- La hoja que ya firmó dice la habitación con la que llegó.
