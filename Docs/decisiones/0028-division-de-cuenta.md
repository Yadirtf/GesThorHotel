# ADR-0028: Dividir la cuenta es guardar porcentajes, no montos

- **Estado:** Aceptada
- **Fecha:** 2026-12-24
- **Historia:** #96
- Precisa ADR-0024 (puntos 1, 7 y 13).

## Contexto

La #96 pide mover cargos entre cuentas de la misma estadía y dividir uno por porcentaje sin perder un centavo. El caso de todos los
días: la empresa paga el hospedaje y el huésped el minibar. El hospedaje no es un renglón: se calcula de las noches, y cambia al
mover, alargar o cancelar la reserva (ADR-0024).

## Opciones

|       | Opción                                                                        | A favor                                                        | En contra                                                                             |
| ----- | ----------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| A     | Partir el cargo en renglones, uno por cuenta                                  | Cada cuenta es una suma                                        | El hospedaje tendría que copiarse, y quedaría viejo al mover la reserva               |
| B     | Una tabla de cuentas con el nombre de quien paga                              | Se ve de quién es cada una                                     | Pide un dato que hoy nadie usa, y escrito a mano sería un dato personal sin autorizar |
| **C** | **Guardar qué porcentaje de cada cargo paga cada cuenta, numeradas de 1 a 5** | **El hospedaje sigue calculado; no hay datos nuevos de nadie** | **Las partes se calculan en cada lectura**                                            |

## Decisión

1. **Una cuenta es un número.** La 1 es la de siempre. Quién la paga se guardará al trasladar su saldo (#101) o al facturarla
   (#107, #113), donde sí hace falta.
2. **`repartos_folio` guarda porcentajes enteros que suman 100**, por consumo o para el hospedaje (`consumo_id` nulo). Mover es 100 % a
   otra. Solo se agrega: de cada cargo manda la versión mayor. Lo que nunca se repartió lo paga la 1.
3. **Las partes van en pesos enteros y suman siempre el cargo:** el resto va a la parte que más perdió al redondear, y si hay empate, a
   la primera. Tres partes iguales no caben en enteros: 34, 33 y 33, en cualquier orden, valen un tercio exacto cada una. Una
   anulación se reparte como su original. El cobro por cancelar sigue el reparto del hospedaje.
4. **El pago es de una cuenta** (`movimientos_folio.cuenta`). El saldo visto y el tope son los de esa cuenta. Su anulación toma la
   cuenta del original en la base, porque la versión anterior de la API no la manda.
5. **La suma de los saldos es el saldo de la reserva,** pero lo que una tiene a favor no paga lo que otra debe.
6. **Repartir no puede dejar ni aumentar un saldo a favor.** Sí puede quedar al quitar noches o cancelar; quitar un consumo que deja a
   una cuenta a favor pide autorización aunque otra deba (ADR-0024, punto 13).
7. **Se guardan todos los cargos de un pedido o ninguno.** No lleva id: pedir lo que ya está responde igual sin escribir. Si otra
   persona repartió antes, 409.
8. **Pide `folios.gestionar` y contraseña,** también en reservas canceladas o terminadas. Con PIN se ve.
9. **La actividad guarda el reparto del hospedaje y cuántos consumos cambiaron,** nunca el concepto. Es de tamaño fijo, porque un pedido
   puede traer 401 cargos: el detalle por consumo queda en `repartos_folio`, con la misma versión.
10. **Hasta 200 repartos por reserva:** cada lectura recorre los anteriores.

## Consecuencias

- El check-out (#102) debe exigir cada cuenta en cero, no la suma.
- Lo ya facturado o trasladado no se podrá repartir (#101, #107).
- La devolución (#236) es por cuenta, con tope en lo que esa tiene a favor.
- Riesgo aceptado: quien lleva la cuenta puede cambiar un consumo pagado por parte de otro cargo que otra cuenta debe, y entonces
  anularlo sin autorización. Ninguna cuenta queda a favor, así que no justifica sacar dinero, y es lo mismo que ya podía hacer sin
  dividir si la reserva debía más que el consumo. Los dos pasos quedan en la actividad.
- La base acepta un reparto de un pago o de una anulación; el dominio no lo escribe y la lectura no lo usa.
- Durante el despliegue, o si se vuelve a la API anterior, un pago de una reserva ya dividida entra a la cuenta 1. Se corrige anulándolo.
