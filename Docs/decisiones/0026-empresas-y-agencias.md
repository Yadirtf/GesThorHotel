# ADR-0026: Empresas y agencias a las que factura el hotel

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #92 y #246

## Contexto

Muchos hoteles hospedan a trabajadores o viajeros de una empresa o una agencia que paga después. Hay que saber a quién se le
factura, a dónde se le cobra y cuánto plazo tiene. De estos datos dependerán trasladar el saldo a la cuenta de la empresa (#101) y
la factura (#107), así que cambiarlos después sale caro.

## Decisión

1. **Módulo y tabla `companias`, llave `compania_id`.** `empresa_id` ya es el hotel que usa GesThorHotel; dos cosas distintas con el
   mismo nombre acaban en una fuga entre clientes. En pantalla se dice «empresa», que es como hablan los hoteles.
2. **Son de toda la cadena,** sin `sede_id`: el NIT y el crédito no cambian de una sede a otra.
3. **El NIT es obligatorio, único por hotel y no se corrige,** ni desde la app ni con permisos de la base. Un NIT equivocado se archiva
   y se registra de nuevo: lo que ya se facturó queda a ese NIT. El dígito de verificación no se guarda, se calcula.
4. **Se archivan, no se borran,** y se pueden volver a usar.
5. **Crédito: un plazo de 1 a 90 días y un tope opcional.** Sin plazo, paga al salir. Sin tope es válido, pero la pantalla y Actividad
   lo dicen. Todavía no limita nada: lo aplicará #101.
6. **Las manejan el dueño y el administrador** (`companias.gestionar`), siempre con contraseña. El administrador de una sede cambia un
   crédito que vale para todas; queda en Actividad. Antes de #101 hay que confirmar si el crédito lo cambia solo el dueño.
7. **Lista sin cursor:** hasta 50, «hay más» y un buscador. Un hotel tiene decenas; el tope de 1.000 solo frena abusos y una carrera
   puede pasarlo por pocas.
8. **Los eventos llevan el id, los campos cambiados y el crédito,** nunca el nombre, el NIT ni el contacto. Como el id lo elige quien
   registra, Actividad busca su nombre aparte del de sedes, tipos y personas.
9. **No se pide** el nombre de la persona de contacto (es un dato personal que necesitaría autorización), la dirección ni el régimen:
   ninguna historia los usa todavía.
10. **El huésped tiene una empresa o ninguna,** `huespedes.compania_id`: la de hoy. El cobro (#101) y la tarifa de convenio guardarán
    la suya; no se deducen de la ficha. Se pone en la ficha, con contraseña, no al registrarlo.
11. **Recepción la elige con `companias.ver`:** activas, solo nombre y NIT, hasta 10. El contacto y el crédito ni salen de la base. La única excepción es
    interna: `folios` pregunta qué empresas tienen crédito, sin su plazo ni su tope, para no pedirles anticipo (ADR-0024, punto 14).
    Recepción puede deducir a cuáles se les fía, porque sus reservas no salen sin anticipo; no ve el plazo ni el tope. Se acepta.
12. **No se bloquea la compañía al asociarla.** Si la archivan en ese instante queda asociada y archivada, lo mismo que si lo hicieran
    después: se conserva y la ficha lo dice.
13. **La reserva guarda su propia empresa,** `reservas.compania_id`: por cuál vino esa vez. Se dice al reservar, es opcional, no se
    copia de la ficha ni la cambia, y no se corrige después: quien se equivoca cancela y reserva de nuevo. Solo se aceptan activas.
    Archivarla después, o en el mismo instante, no cambia la reserva. Si el huésped retira su autorización se deja de mostrar, pero
    sigue guardada: es a quién se le factura (#101). Las de un grupo no la llevan: responde
    la del grupo (ADR-0027, puntos 24 a 27).
14. **Con PIN no se pone ni se ve,** como en la ficha. La API responde `null`, no un error: la lista se sigue viendo, y repetir
    una venta con PIN no delata que lleva empresa. El plan de convenio se muestra como «Tarifa acordada», porque su nombre suele
    ser el de la empresa. Lo mismo si quien se hospeda retiró su autorización.
15. **La tarifa de convenio es un plan de precios más** (ADR-0017 puntos 18 a 22): misma cuenta, mismo total comparado y mismas
    reglas de cancelación. `planes.convenio` dice a quién se le ofrece y no cambia después de crearlo. Cada clase tiene su tope
    por sede: 10 para todos y 20 de convenio.
16. **Una empresa tiene una tarifa de convenio por sede, o ninguna:** tabla `convenios`. La pone quien define los precios
    (`tarifas.gestionar`). A una archivada solo se le puede quitar. Archivar el plan la quita a todas las que la tenían, y el hecho
    guarda cuáles eran.
17. **Un convenio nunca se le ofrece a otro.** La cotización lo trae solo si se dice por cuál empresa vienen, y al vender se
    comprueba de nuevo. Los planes para todos se le siguen ofreciendo a la empresa. En pantalla queda marcado el convenio si
    nadie había elegido plan.
18. **Lo vendido conserva su plan:** cambiar fechas usa el de la reserva, aunque la empresa ya no lo tenga.

## Consecuencias

- El contacto de una empresa puede ser el de una persona natural con NIT. Por eso no sale en eventos ni en el registro.
- Quien escriba el dígito de verificación pegado al NIT, sin guion, recibe un aviso en pantalla, pero la API lo acepta: hay NIT
  legítimos de 10 cifras.
- El texto autoriza guardar cuál es la empresa, no enviarle datos del huésped. Hay que confirmarlo antes de mandarle cuentas con nombres (#101).
- Los plazos máximos entre empresas (Ley 2024 de 2020) están por confirmar con un abogado.
- **Volver a una versión de la API anterior a los convenios los ofrecería a todos,** porque no lee `planes.convenio`. Antes hay que
  archivarlos. Durante el despliegue pueden convivir unos minutos: no se crean convenios hasta que termine.
