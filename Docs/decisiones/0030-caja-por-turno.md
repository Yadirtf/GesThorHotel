# ADR-0030: Cada quien responde por su caja, y se cuenta sin ver cuánto debería haber

- **Estado:** Aceptada
- **Fecha:** 2026-12-24
- **Historia:** #97
- Precisa ADR-0024 (pagos y anulaciones) y ADR-0029 (devoluciones).

## Contexto

El hotel recibe dinero por cuatro medios y nadie sabía, al terminar un turno, si lo anotado era lo que había. La historia pide abrir la
caja con una base, cerrarla con el arqueo por medio y dejar registro de las diferencias.

## Opciones

|       | Opción                                     | A favor                                             | En contra                                                |
| ----- | ------------------------------------------ | --------------------------------------------------- | -------------------------------------------------------- |
| A     | Una caja por sede y turno                  | Un solo conteo                                      | Si falta dinero no se sabe quién responde                |
| B     | Mostrar lo esperado al contar              | Más rápido                                          | Se copia el número en vez de contar                      |
| **C** | **Una caja por persona, contada a ciegas** | **Cada diferencia tiene dueño y el conteo es real** | **Dos personas con el mismo cajón deben cerrar y abrir** |

## Decisión

1. **Una caja abierta por persona y sede,** también para el dueño si cobra. La base de datos lo garantiza.
2. **Cada pago, devolución o anulación guarda su turno,** y lo pone la base, no la aplicación: el turno abierto de quien cobra. Una
   anulación va al turno del pago que anula, aunque la haga otra persona.
3. **Se cuenta a ciegas.** La respuesta de la caja abierta no dice lo esperado. Si el conteo no cuadra, se dice la diferencia, la caja
   sigue abierta y el intento queda en la actividad, aunque después se cuente otra vez.
4. **Con diferencia se cierra con un motivo de lista por cada medio.** Los medios nunca se suman entre sí.
   Un gasto, o un pago que aún no aparece, solo explican que falte.
5. **Un cierre no se corrige ni se borra.** Lo que se anule después se muestra aparte, sin cambiar el arqueo.
6. **Una caja olvidada no se cierra sola:** nadie la habría contado. La cierra su dueño o quien tenga `caja.supervisar` (dueño y
   administrador).
7. **Siempre con contraseña,** nunca con PIN.
8. **En dos entregas.** Primero se puede abrir y cerrar; después se exige la caja abierta para mover dinero. Así nadie se queda sin
   cobrar mientras se publica.
9. **Sin caja abierta no se anota ningún pago ni devolución,** con ningún medio: `folio.caja_cerrada`. Los consumos y las
   anulaciones no la piden. Se comprueba con el turno de las cuentas tomado, así nadie la cierra entre la pregunta y el pago.
10. **Quien recibió un dinero no lo anula,** aunque su caja ya esté cerrada, salvo el dueño (`folios.anular_propios`): cobrar en
    efectivo, anular y guardarlo dejaría la caja cuadrada.

## Consecuencias

- Los pagos anteriores, y los que se anotaron sin caja antes de la segunda entrega, no pertenecen a ningún turno.
  Los puede anular cualquiera con permiso, porque no hay caja que cuadrar.
- La base todavía acepta un pago sin caja, para no tumbar los cobros de la versión anterior mientras se publica. Lo exigirá una
  migración posterior.
- Riesgo aceptado: quien cobra puede cancelar o anular un consumo, registrar la devolución en efectivo y quedarse con ella; o
  anular con una segunda cuenta suya. La caja cuadra, pero queda en la actividad con su autor. El informe de caja (#110) debe
  señalar las devoluciones de quien recibió el pago.
- Una sede con una caja abierta no se desactiva: adentro ya nadie podría contarla.
- Cada conteo queda en el registro con lo contado, aunque en Actividad solo se vea la diferencia.
- Los gastos y retiros todavía no se registran: aparecen como diferencia con su motivo.
- Riesgo aceptado: al contar mal a propósito se conoce la diferencia. Queda en la actividad con su autor.
- El informe de caja (#110) y la auditoría nocturna (#109) leen de `turnos_caja` y `arqueos_caja`.
