# ADR-0017: Reservas

- Estado: aceptada (2026-12-22, con la aprobación general de Inge para implementar el backlog).
- Historia: #80. Precisa ADR-0005, ADR-0012, ADR-0014 y ADR-0015.

## Contexto

Recepción reserva mientras habla por teléfono. La reserva promete un tipo de habitación, unas noches, un precio y unas
condiciones: nada de eso puede cambiar después porque alguien edite el inventario, las tarifas o las políticas.

## Decisión

1. **Una reserva es una habitación.** Un grupo (#93) reunirá varias reservas. `estadias` apunta a `reservas`, no al
   revés: partir una estadía entre dos habitaciones (#103) solo quita un `UNIQUE`.
2. **Cada dato en un solo sitio.** Las fechas viven en `estadias`, el precio de cada noche en `noches_reserva` y el total
   es su suma. El autor y la hora están en la actividad. No hay columna de estado hasta que exista un segundo (#95).
3. **El precio lo calcula el servidor.** La app manda el total que se dijo (`totalVisto`) solo para compararlo: si ya no es
   ese, ni más ni menos, no se guarda nada y se confirma con el huésped. Si cambia mientras hablan, la app lo avisa y no
   deja reservar hasta que se lo digan.
4. **Un reintento nunca vende dos veces.** La app genera el id. Con el turno de la sede tomado, primero se busca por
   ese id; solo si no existe se rechaza por fecha, precio, cupo o huésped. Si un intento sin respuesta termina en un
   rechazo que no alcanzó a buscarla (403 o 400), la app dice que no sabe si quedó, nunca que no.
5. **El número** que se dicta es consecutivo por sede desde 1001: `max + 1` con el turno de ventas tomado y un `UNIQUE`
   de respaldo. Es una excepción a la tabla de contadores de ADR-0005: aquí nada se borra y las ventas ya van de una en
   una.
6. **Sin autorización de datos, sin datos.** `huesped_id` queda en `NULL` y la reserva se reconoce por su número. No hay un
   campo libre «a nombre de»: sería guardar el dato sin permiso (ADR-0015). Ponerle el huésped después es de #98.
   Una reserva ya hecha conserva el nombre de quien retiró su autorización mientras el hotel la necesite para cumplirla:
   desde el día siguiente a la salida ya no se muestra. Si la retira en el mismo instante en que se vende, la venta puede
   quedar con su huésped: rige esta misma regla.
7. **Lo vendido no se apaga.** Una sede con noches vendidas desde hoy no se desactiva y un tipo con reservas no se elimina.
8. **Con PIN** se cotiza, se reserva y se ven las 20 últimas reservas, no las anteriores; también se busca a un huésped por su número exacto y se
   registra uno nuevo. Es la tarea del turno, tiene tope por cuenta y queda a nombre de la persona. Abrir una ficha,
   corregirla, revelar el documento o cambiar una autorización siguen pidiendo la contraseña.

## Consecuencias

- Hasta #95 una reserva mal hecha no se puede cancelar: es la siguiente historia de reservas.
- La base no comprueba que `noches_reserva` tenga las mismas noches que `estadias`: lo cuidan el caso de uso y sus pruebas.
  #85 debe cambiar las dos en la misma transacción.
- Con PIN se podrían ocupar muchas noches de mala fe. Se acepta: hay tope por cuenta (120 ventas por hora), el PIN solo
  sirve en un equipo del hotel y cada venta queda a nombre de quien la hizo.
- La habitación se asigna sola, la primera libre por número, y la app no la dice: moverla es de #85 y #103.
