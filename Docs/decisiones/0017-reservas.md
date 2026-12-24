# ADR-0017: Reservas

- Estado: aceptada (2026-12-22, con la aprobación general de Inge para implementar el backlog).
- Historias: #80 y #95. Precisa ADR-0005, ADR-0012, ADR-0014 y ADR-0015.

## Contexto

Recepción reserva mientras habla por teléfono. La reserva promete un tipo de habitación, unas noches, un precio y unas
condiciones: nada de eso puede cambiar después porque alguien edite el inventario, las tarifas o las políticas.

## Decisión

1. **Una reserva es una habitación.** Un grupo (#93) reunirá varias reservas. `estadias` apunta a `reservas`, no al
   revés: partir una estadía entre dos habitaciones (#103) solo quita un `UNIQUE`.
2. **Cada dato en un solo sitio.** Las fechas viven en `estadias`, el precio de cada noche en `noches_reserva` y el total
   es su suma. El autor y la hora están en la actividad. No hay columna de estado: una reserva está
   cancelada si tiene fila en `cancelaciones`, y en pie si no.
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
8. **Con PIN** se cotiza, se reserva y se ven las 20 últimas reservas, no las anteriores; también se busca a un huésped
   por su número exacto y se registra uno nuevo. Es la tarea del turno, tiene tope por cuenta y queda a nombre de la
   persona. Buscarlo por nombre, abrir su ficha, ver sus reservas (#84), corregirla, revelar el documento o cambiar una
   autorización siguen pidiendo la contraseña.

### Cancelar y «No llegó» (#95)

9. **Tres motivos.** `huesped`: lo pidió. `hotel`: fue un error o no puede recibirlo, y nunca cuesta. `no-show`: no llegó.
   Los dos primeros, hasta el día de entrada (`hotel`, uno más); `no-show`, desde el día siguiente y por 7 días. Después
   es una salida anticipada (#102). #98 exigirá además que no haya check-in.
10. **Lo que se cobra** sale de la política con que se vendió, no de la de hoy: gratis hasta el minuto límite, incluido;
    después, el 20 % del total en pesos enteros y hacia abajo. Vale igual para quien reservó con el plazo ya vencido.
11. **La app manda lo que se dijo** (`penalidadVista`), como al reservar: si cambió, no se cancela y se vuelve a decir.
12. **Solo queda anotado.** `cancelaciones` guarda motivo y penalidad y solo se inserta. El cobro es un cargo de la cuenta
    (#86). No se deshace: la habitación pudo venderse otra vez. El mismo pedido repetido devuelve lo que quedó.
13. **El no-show automático** llega con el cierre del día (#109): usará estas mismas reglas y este mismo guardado, y le
    agregará la fecha hotelera y un camino sin `penalidadVista`, porque nadie está al teléfono.
14. **Con PIN** se busca una reserva por su número, si sigue en pie y no ha terminado, y se cancela si lo pide el
    huésped. Una que ya terminó responde como si no existiera. Cancelar por el hotel y marcar «No llegó» piden la
    contraseña: bajan lo que se debe, y desde #86 eso es la cuenta (ADR-0024).

### Calendario (#85)

- `GET /calendario` devuelve la ventana completa de la sede, sin páginas: hasta 31 noches, desde 31 días atrás hasta 730
  adelante. Lo acota el tope de habitaciones por sede. Incluye a quien sale el primer día, porque esa mañana todavía
  ocupa la habitación, y nunca las estadías liberadas.
- El nombre sigue la regla del punto 6: desde el día siguiente a la salida ya no se muestra el de quien retiró su
  autorización.
- **Con PIN** se ve de ayer a 14 días: es lo que pide el turno. Más allá, la contraseña.
- Reservar desde un espacio libre manda `habitacionId`. Si ya no está libre se rechaza (`reserva.habitacion_ocupada`) y
  no se asigna otra: se la prometieron al huésped. Con `null` la elige el servidor.

### Mover y cambiar fechas (#85)

- **Lo vendido conserva su precio.** La noche que se queda vale lo que se dijo al reservar; la que se agrega, la tarifa de
  hoy del tipo vendido, con su plan y sus personas; la que se quita deja de contar. Pasar a otro tipo de habitación no
  cambia el precio, pero todos deben caber.
- **Antes de llegar se cambia todo**, si la entrada nueva es de hoy en adelante. Desde el día siguiente a la entrada solo
  se alarga, en la misma habitación: salir antes es de #102 y pasarla a otra con el huésped adentro, de #103.
- **No se quitan noches cuando cancelar ya cuesta.** Correr las fechas también las quita. Si no, bastaría con acortar
  la reserva para no pagar la penalidad. Si las fechas nuevas dejan la reserva en ese punto, la app lo dice antes de
  guardar, porque ya no se podría volver atrás.
- **La estancia mínima** se vuelve a comprobar si cambia la entrada o se queda menos noches; alargar nunca la incumple. La
  excepción del punto 16 es para vender una noche vacía: quien ya cumplía el mínimo no lo suelta el día en que llega. Con
  el plan archivado no se agregan noches.
- **Nadie pisa lo de otro.** `estadias.version` sube con cada cambio y la app manda la que miraba. Repetir un cambio que
  ya quedó responde que sí, sin escribir ni registrar de nuevo, salvo que el total sea otro que el que se dijo.
- **La app manda el total que se dijo** (`totalVisto`), o `null` si no se habló de precio: así solo se guarda si no cambia.
- **Con PIN** se mueve y se alarga; bajar el total pide la contraseña.
- **La base lo respalda** (0038): al confirmar comprueba que cada noche ocupada tenga su precio y ninguna otra, en la
  sede de la fila aunque el contexto haya cambiado. No deja quitar una noche que ya pasó ni una de una reserva cancelada,
  ni reescribir dónde o desde cuándo durmió alguien. Lo que no protege es el precio de una noche por venir: quien tenga
  las credenciales de la API puede borrarla y volverla a escribir con otro.

### Estancia mínima (#79)

15. **La pone la temporada**, con o sin precios propios: de 2 a 30 noches. Manda la temporada de la noche de entrada y
    cuentan todas las noches, también las de fuera. Quien entra antes y pasa por ella no tiene mínimo.
16. **No se le exige a quien llega hoy** o pasada la medianoche: una habitación vacía esta noche ya no se vende. A los
    demás, nadie se la puede saltar desde la app: para una excepción se cambia la temporada, y queda en la actividad.
17. **Se comprueba al vender**, con las tarifas leídas antes de tomar el turno, como el precio. Lo ya reservado no cambia y
    un reintento recibe su reserva aunque entretanto se haya puesto un mínimo. Volver a una versión anterior de la API deja
    de exigirlo, sin borrarlo.

### Planes de precio (#79)

18. **Un plan es otra forma de cobrar la misma noche** en toda la sede: suma por persona (desayuno, media pensión),
    descuenta un porcentaje, o las dos. Primero el descuento, en pesos enteros y sin bajar la noche de $ 1.000; después lo
    que suma cada persona. Hasta 10 activos por sede.
19. **Lo que se le prometió al huésped no cambia.** El nombre y si es reembolsable son fijos: para cambiarlos se archiva el
    plan y se crea otro. Archivar no se deshace. La reserva guarda su plan y las noches con el precio ya calculado.
20. **Sin plan se cobra la tarifa normal**, y nunca se pasa a ella en silencio: si archivan el plan mientras se habla, la
    venta se rechaza (`reserva.plan_no_disponible`) y se vuelve a decir el total. Se comprueba con los planes leídos
    antes de tomar el turno, como el precio (punto 17): una venta en curso puede quedar con el plan recién archivado.
21. **No reembolsable** es pagar el 20 % desde que se reserva, el máximo de la Ley 300 de 1996, art. 65; no el total. Por el
    hotel sigue sin costar.
22. **Derecho de retracto.** Una reserva no reembolsable se cancela sin costo hasta el quinto día hábil después de la venta
    (Ley 1480 de 2011, art. 47), sin pasar de la entrada. No aplica si la estadía empieza antes de cinco días. Los festivos
    se calculan con la Ley 51 de 1983 y el del 9 de julio, creado por una ley de junio de 2026; uno futuro entra con el
    año desde el que rige. Es nuestra lectura de la norma: falta que la confirme un abogado.

## Consecuencias

- Volver a una versión de la API anterior a los planes, o convivir con ella al desplegar, ignora `no_reembolsable_desde` y
  puede perdonar una penalidad. Mientras tanto no se cancelan reservas con plan.
- La base no comprueba que la condición de la reserva sea la de su plan: lo cuidan el caso de uso y sus pruebas. #85 y #93
  deben respetarlo.
- El nombre del plan lo dice el módulo de tarifas (`NOMBRES_PLANES`), también de los archivados.
- Las reservas con la tarifa normal siguen las políticas de la sede, aunque el plazo sea más corto que el del retracto. Se
  decide con el abogado.

- Recepción, con su contraseña, puede quitar un cobro diciendo que fue error del hotel. Se acepta: queda en la actividad
  con su nombre y lo que dejó de cobrarse.
- Hasta #98 la app no sabe si el huésped está alojado: marcar «No llegó» por error suelta sus noches. #98 debe impedirlo.
- La base no compara la penalidad con el total ni exige que cada cancelación suelte su estadía: lo cuidan el caso de uso y
  sus pruebas. #86, que la cobrará, debe volver a calcular ese máximo.
- La base comprueba que `noches_reserva` tenga las mismas noches que `estadias` al cambiar la estadía (#85), no al vender:
  ahí lo cuidan el caso de uso y sus pruebas.
- #86 debe cobrar desde `noches_reserva` y decidir qué hacer si se quita una noche ya cargada. #98 debe impedir mover la
  reserva de quien ya hizo el check-in.
- Con PIN se podrían ocupar muchas noches de mala fe. Se acepta: hay tope por cuenta (120 ventas por hora), el PIN solo
  sirve en un equipo del hotel y cada venta queda a nombre de quien la hizo.
- La habitación se asigna sola, la primera libre por número, salvo que se elija en el calendario (#85).
