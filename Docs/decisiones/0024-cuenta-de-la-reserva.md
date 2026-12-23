# ADR-0024: La cuenta de la reserva se calcula, y lo anotado solo se agrega

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #86
- Precisa ADR-0012 (qué se abre con PIN), ADR-0014 (par nuevo) y ADR-0017 (cobro por cancelar).

## Contexto

La #86 pide ver cuánto debe un huésped, cargarle consumos y registrar sus pagos. El hospedaje ya vive en `noches_reserva`, y el
cobro por cancelar en `cancelaciones`. Los dos cambian después de vender: la reserva se mueve, se alarga o se cancela.

## Opciones

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| A | Copiar cada noche como un cargo del folio | Una sola tabla que sumar | Dos sitios con el mismo dato: mover o cancelar obligaría a corregir cargos |
| B | Guardar el saldo y actualizarlo | Se lee rápido | Un saldo guardado se puede dañar, y nadie sabría cuál es el bueno |
| **C** | **Calcular desde las noches, la cancelación y los movimientos** | **Un dato, un sitio; mover la reserva deja la cuenta al día sola** | **Se suma en cada lectura (hasta 366 noches y 500 movimientos)** |

## Decisión

1. **El módulo `folios` depende de `reservas`, nunca al revés.** Lee por el puerto `CuentaDeReserva`. No hay tabla de folios:
   cada reserva tiene una cuenta. Separarla por quien paga es la #96.
2. **`movimientos_folio` solo admite agregar.** Ni la aplicación puede cambiar o borrar un renglón (permisos y RLS). Un error se
   anula con su inverso (#87).
3. **Saldo = hospedaje (o cobro por cancelar) + consumos − pagos.** Nunca se guarda. Negativo es a favor del huésped.
4. **El cobro por cancelar nunca pasa del 20 %** del total, aunque se haya guardado más (ADR-0017).
5. **Anotar toma dos turnos por sede, siempre en este orden:** `folios` y luego `reservas`. Así un pago no se cruza con otro ni con una
   cancelación. Bloquear filas no sirve: lo que falta por ver son filas nuevas.
6. **Repetir no cobra dos veces.** La app genera el id del movimiento. El mismo id con el mismo contenido responde igual; con otro, 409.
7. **El pago dice qué saldo se vio.** Si ya no es ese, no se guarda y se muestra el nuevo. Tampoco se acepta más de lo que falta.
8. **Con PIN se ve la cuenta y se agregan consumos; un pago pide la contraseña** (ADR-0012: con PIN, nunca caja).
   Con PIN, hasta el día de la salida. Marcar «No llegó» también pide la contraseña: cambia el hospedaje por un cobro menor.
9. **Consumos desde el día de entrada hasta el siguiente a la salida,** en reservas en pie. Los pagos se reciben siempre: un anticipo
   llega antes, y el cobro por cancelar, después.
10. **La actividad guarda el valor y el medio, no el concepto:** lo escribe una persona y puede traer datos del huésped.

## Consecuencias

- Las reservas anteriores a esta historia aparecen debiendo todo: sus pagos nunca se registraron.
- Quitar noches ya pagadas deja saldo a favor. Devolver el dinero necesita su propia historia, antes del cierre de caja (#97).
- El cierre del día (#109) no debe crear cargos por noche: ya están en la cuenta.
- El valor de un consumo incluye impuestos. Separarlos es de la factura (#107, #108).
- Topes: 400 consumos y 100 pagos por reserva, para que la suma tenga límite.
