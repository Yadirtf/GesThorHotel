# ADR-0043: Los informes se calculan al leer, por sede

- **Estado:** Aceptada
- **Fecha:** 2026-12-30
- **Historia:** #110
- Precisa ADR-0017 (cobro por cancelar), ADR-0024 (las noches son de la reserva) y ADR-0042 (cierre del día).

## Contexto

El dueño, el administrador y el contador necesitan saber cuánto se llenó el hotel, a qué tarifa y cuánto se recibió. Las cifras
de un día ya cerrado pueden cambiar (ADR-0042): una estadía que se alarga, alguien que se fue antes, un pago anulado.

## Opciones

|     | Opción                                   | A favor                            | En contra                                                              |
| --- | ---------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------- |
| A   | Una tabla de resumen por día             | Leer un año es inmediato           | Hay que rehacerla con cada cambio del pasado; si falla, miente callada |
| B   | Una vista materializada                  | La mantiene la base                | No respeta RLS y se queda atrás entre refrescos                        |
| C   | Calcular al leer  | Nunca contradice la cuenta ni la caja | Cada consulta suma las noches del periodo                              |

## Decisión

Opción C.

1. **Noche vendida** es una fila de `noches_reserva` cuya estadía no se soltó. Quien no tiene check-in también cuenta, y se dice
   cuántas son. Las canceladas y las que no llegaron no cuentan; lo que se les cobra va aparte, por fecha de entrada.
2. **Ingreso** es lo que valen esas noches, con impuestos y plan y sin consumos. Es lo vendido, no lo cobrado.
3. **ADR** es ingreso entre noches vendidas y **RevPAR** es ingreso entre habitaciones disponibles, en pesos enteros y con un solo
   redondeo. En un periodo se divide la suma entre la suma. Sin ventas o sin habitaciones no hay cifra: nunca un cero inventado.
4. **Habitaciones disponibles**: en un día cerrado, las que guardó el cierre (varios días
   cerrados juntos llevan las de ese momento). En los demás, las activas de hoy, y se dice que es
   un estimado. Nunca menos que las vendidas: la ocupación no pasa del 100 %. «Fuera de servicio» cuenta como disponible,
   porque solo se guarda el estado vigente.
5. **Antes del primer dato** de la sede (su primera noche vendida o su primer cierre) no hay cifras y no suma.
6. **Lo que ya pasó y lo que está por venir** van en totales separados. Por venir es desde la noche que está corriendo.
7. **Una sede a la vez.** Sumar sedes es del módulo opcional `cadena`.
8. **Permiso `informes.ver`**: dueño, administrador y contador, siempre con contraseña. Recepción no. Al contador no se le
   exige la verificación en dos pasos, igual que con lo que deben las empresas: quien quiera la conecta.
9. **Cada dato lo lee su dueño** por un puerto con su propia transacción de solo lectura. El módulo `informes` no tiene tablas ni
   SQL. No es un par de ADR-0014: una venta entre una lectura y otra solo adelanta la cifra siguiente.
10. **Topes**: 366 días por consulta y 30 consultas por minuto y persona. En cada proceso se calculan dos a la vez y los
    demás esperan turno: sin eso, un hotel pidiendo muchos demoraba las ventas de los otros.

## Consecuencias

- El mismo periodo puede dar otra cifra mañana. Es correcto, y la pantalla lo debe decir.
- Con cientos de habitaciones y varios años, si un informe pasa de 300 ms se revisa la opción A.
- Desde la migración 0064 cada movimiento de la cuenta guarda quién lo anotó. En los de antes queda vacío: no se sabe.
