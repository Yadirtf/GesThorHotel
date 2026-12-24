# ADR-0027: Reservas de grupo

- **Estado:** aceptada
- **Fecha:** 2026-12-24
- **Historia:** #93 y #246

## Contexto

Eventos y agencias piden varias habitaciones en una llamada, con alguien que responde por todas. El ADR-0017 ya fijó que una reserva es una habitación.

## Decisión

1. **Un grupo une reservas normales** con `reservas.grupo_id`. Cada una conserva su precio, plan, política, cancelación, cuenta y lugar en el calendario. No hay un segundo tipo de venta.
2. **Responde un huésped o una empresa, nunca los dos, y va en `grupos`**, no en cada reserva: no se hospeda en todas. La base lo impide. Puede faltar si no autoriza el uso de sus datos (ADR-0015): negarse no impide reservar. El grupo se nombra entonces por su número, consecutivo por sede.
3. **Sin nombre libre del grupo.** «Matrimonio Pérez» sería un dato personal sin autorización.
4. **Todo o nada.** Se venden de 1 a 20 habitaciones por envío, de varios tipos y con las mismas fechas y plan. Si no alcanzan, no se vende ninguna y la respuesta dice cuántas quedan. Un grupo tiene hasta 100 reservas en pie. En cada envío, las de un mismo tipo llevan las mismas personas: las distintas se agregan después.
5. **Mismo turno de las ventas.** Las habitaciones de todos los tipos se retienen en una sola sentencia y por id, para que dos ventas nunca las tomen en orden contrario.
6. **Repetir no vende dos veces.** La app genera los ids del grupo y de cada reserva. Un pedido cuyas habitaciones ya están todas en el grupo, con los mismos datos, no vende nada y devuelve el grupo; con esos ids y otros datos se rechaza.
7. **El responsable y el grupo no se cambian ni se borran:** son lo que se vendió junto. Las reservas se cancelan una por una.
8. **Agregar habitaciones usa los datos del responsable.** Si retiró su autorización no se le vende más a su nombre (ADR-0017, punto 6): las nuevas van en otro grupo. Si responde una empresa, la regla es la 24.
9. **Vender un grupo pide la contraseña.** Con PIN se ve uno que no ha terminado, sin lo cancelado.

### Apartar sin vender

10. **Lo apartado no es una reserva.** Va en `bloqueos` y `habitaciones_apartadas`, con habitaciones concretas: no tiene número, cuenta, huésped ni llegada. Un grupo puede existir solo con habitaciones apartadas.
11. **Vence solo.** Está vivo mientras nadie lo libere y `hasta` no haya pasado en la hora del hotel. Cada lectura lo calcula: no hay tarea programada que pueda fallar. Lo vencido o liberado no revive; se aparta de nuevo.
12. **La fecha límite no pasa del día de la llegada.** La app propone siete días antes. Alargarla exige que quien responde siga autorizando sus datos; acortar y liberar, no. Se cambia mandando la fecha que se veía, para no pisar el cambio de otra persona.
13. **La base impide el cruce.** Dos disparadores rechazan una estadía sobre una habitación apartada y al revés, con el mismo error que dos estadías cruzadas. El turno de reservas ordena los envíos; el disparador es el respaldo.
14. **Sin precio.** Rige el del día en que confirmen, y la pantalla lo dice. Por eso se puede apartar un tipo que aún no tiene tarifa. La estancia mínima sí se exige.
15. **Topes:** 50 habitaciones y 31 noches por envío, 20 envíos vivos por grupo y 100 por sede. Evitan retirar mucho por error, no a alguien con contraseña que insista: eso queda en Actividad y se libera.
16. **Apartar, prorrogar y liberar piden la contraseña:** quitan o devuelven inventario. Con PIN solo se ven.

### Confirmar lo apartado

17. **Confirmar es agregar al grupo.** La misma venta, con el lote (`bloqueoId`) del que se toman las habitaciones. Precio del día, plan, topes, permisos y reintentos son los mismos.
18. **Con las noches apartadas.** Para otras fechas se libera y se reserva de nuevo. La estancia mínima no se vuelve a exigir: ya se cumplía al apartar, y una regla posterior no rompe lo prometido.
19. **Se puede confirmar una parte.** Las demás siguen apartadas hasta su fecha. Cada habitación se confirma una sola vez (`confirmada`, sin vuelta atrás en la base); al confirmar la última, el lote se cierra.
20. **Esta noche no se entrega una dañada,** tampoco si estaba prometida (ADR-0018, punto 5). Para otra llegada se deja para el final, pero se confirma.
21. **Una habitación apartada conserva su tipo** hasta confirmarla, liberarla o que venza: la base rechaza el cambio.
22. **Repetir un envío ya vendido no confirma nada más,** aunque ahora traiga un lote: devuelve el grupo como quedó.
23. **Cancelar una reserva confirmada la devuelve a la venta,** no a lo apartado.

### Cuando responde una empresa o agencia

24. **Una empresa archivada no recibe nada nuevo:** no se agrega, no se aparta más, no se alarga la fecha ni se confirma lo apartado, hasta que la vuelvan a usar. Lo vendido sigue igual, y lo apartado se puede acortar o liberar. Lo que ya estaba en curso cuando la archivan puede entrar, como en una reserva suelta (ADR-0026, punto 13).
25. **La empresa no se copia a cada reserva,** y una reserva de grupo no puede llevar otra. Quien cobre o facture (#101, #113) lee la de la reserva y, si no tiene, la del grupo.
26. **Rige su tarifa de convenio** al crear, agregar y confirmar (ADR-0026, puntos 15 a 18).
27. **Con PIN el grupo se nombra por su número,** sin la empresa. Si se vendió con convenio dice «Tarifa acordada», como una reserva suelta (ADR-0026, punto 14).

## Consecuencias

- Cuentas, llegadas, limpieza y cancelaciones no cambian.
- La lista muestra los 50 grupos que llegan primero, sin más páginas: a los demás se llega por sus reservas o el calendario.
- La fecha de hoy se lee antes de esperar el turno, como en una reserva suelta: un envío que cruza la medianoche conserva la del día en que se pidió.
- Una habitación o una sede con algo apartado vivo no se puede desactivar.
- Si hay que volver a una versión anterior de la API, primero se libera lo vivo: esa versión no lo ve y ofrecería habitaciones que la base rechaza. No hay venta doble. Si se vuelve a la que no confirma, se devuelve también la app; lo confirmado a medias se le ve apartado hasta que venza.
- La API anterior a la empresa responsable muestra esos grupos sin nombre y les vende sin convenio, también los minutos en que conviven al desplegar. Si hay que volver a ella, no se les agrega ni confirma nada.
- Quedan para después: la cuenta única (#96, #101) y la factura única (#113).
