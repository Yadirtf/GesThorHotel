# ADR-0014: Transacción compartida entre módulos

- Estado: aceptada (2026-12-22, con la aprobación general de Inge para implementar el backlog).
- Historia: #73. Precisa ADR-0001 y ADR-0005.

## Contexto

Vender una noche exige que la habitación siga activa y sea del tipo pedido hasta confirmar la estadía. El inventario es
de `habitaciones` y las noches ocupadas son de `reservas`: son datos de dos módulos en una sola regla.

## Alternativas

| Opción                                                                            | Resultado                                             |
| --------------------------------------------------------------------------------- | ----------------------------------------------------- |
| **Puerto en el `index.ts` del dueño que recibe la transacción abierta (elegida)** | Atómico; ata los dos módulos a una misma base         |
| Eventos y copia local del inventario                                              | El dato llega tarde: se vende una habitación inactiva |
| Puerto con su propia transacción                                                  | La retención termina antes de insertar la estadía     |
| `reservas` lee la tabla `habitaciones`                                            | Rompe la propiedad de las tablas                      |

## Decisión

1. **Cuándo.** Un módulo publica un puerto que recibe `TransaccionAbierta`, un tipo opaco, solo si una regla exige
   atomicidad con datos de otro. Todo lo demás sigue por eventos (ADR-0009).
2. **Quién.** Solo lo llama la infraestructura. Cada módulo consulta únicamente sus tablas, y el puerto no abre,
   confirma ni revierte.
3. **Cada par se autoriza** en `transaccion-compartida-solo-con-adr` (dependency-cruiser). Hoy: `reservas` →
   `habitaciones`, con `HabitacionesVendibles`, y `reservas` → `empresas`, con `SedeVendible` (#80, ADR-0017); y `folios` → `reservas`,
   con `CuentaDeReserva` (#86, ADR-0024); y `limpieza` → `habitaciones` y `reservas`, con `EstadosParaLimpieza` y `OcupacionDelDia`
   (#89, ADR-0025); y `folios` → `companias` (#101, ADR-0033 y ADR-0034).
   El calendario (#85) lee habitaciones (`plano`) y estadías en la misma foto (`REPEATABLE READ`, solo lectura): en dos
   transacciones, una venta o un cambio de tipo entre ambas lecturas mostraría algo que nunca existió.
4. **Regla inversa.** Si cumplirla crearía un ciclo, el módulo dependiente puede poner en la tabla del otro un
   disparador que solo rechaza: `SECURITY INVOKER`, sin escribir, consultando solo tablas propias y con una restricción
   con nombre que el otro módulo traduce. Hoy: `habitaciones_con_noches_vendidas` (migración 0018), que impide
   desactivar una habitación con noches vendidas desde hoy, y `sedes_con_noches_vendidas` (0025), lo mismo con la sede, y `habitaciones_apartada_conserva_tipo` (0045), que impide cambiarle el tipo a una apartada.

### Cómo se evita la sobreventa (#73)

- `estadias` guarda `[entrada, salida)` por habitación, y la restricción `estadias_sin_cruces` hace imposible que dos
  se crucen, venga de donde venga la escritura.
- Las ventas de una sede van de una en una (`EscriturasPorSede`, recurso `reservas`). Sin ese turno, dos ventas a la vez
  elegirían la misma habitación y una fallaría aunque hubiera otras libres.
- La habitación se retiene con `FOR SHARE`: desactivarla, eliminarla o cambiarla de tipo espera a la venta.
- Una habitación con noches vendidas sí puede cambiar de tipo: sigue ocupada, ahora contada en el tipo nuevo. El tipo
  que se prometió al huésped lo guarda la reserva (#80).
- Hasta 366 noches, con entrada desde ayer (quien llega pasada la medianoche) y hasta 730 días adelante. «Hoy» es el día
  del calendario en Colombia; la fecha hotelera llega con el cierre del día (#109), que debe revisar esta regla y el
  disparador.
- #95 (cancelar) libera las noches sin borrar la fila: `estadias.liberada_por` apunta a la cancelación, se escribe una sola
  vez, y ni la exclusión ni los disparadores cuentan lo liberado (migración 0026).
- #85 (mover y cambiar fechas) da `UPDATE` sobre la habitación, las fechas y la versión de `estadias`, nunca sobre una
  liberada. #103 (cambiar con el huésped adentro) usa el mismo camino.

### Lo que debe cumplir quien escriba `estadias`

- Retener la habitación con `HabitacionesVendibles` en la misma transacción, también al mover (#85) o importar: la llave
  foránea no mira si está activa.
- #80 guarda estadía, reserva y evento (con su autor) en una sola transacción, con `CambiosReservas`. Busca
  primero la reserva por su id: un reintento de la última habitación debe devolver la venta, no «no quedan».
- #80 guarda además el número de la política vigente de la sede (#70), con llave foránea a `politicas_sede`: lo da
  `fijarPoliticaVigente`, en esa misma transacción. Esa tabla solo se inserta, así que las condiciones con que se
  creó una reserva no cambian. #95 calcula con ellas lo que se cobra por cancelar tarde o no llegar: hoy, el 20 % del
  precio total (Ley 300 de 1996, art. 65).
- Una sede con noches vendidas desde hoy no se desactiva (#80).
- `HabitacionesVendibles` dice cuáles están fuera de servicio; la venta de hoy las aparta y la de mañana no (#81, ADR-0018).

## Consecuencias

- Separar `reservas` o `habitaciones` en un servicio exige rediseñar esta operación.
- Un disparador no se ve leyendo `habitaciones`: por eso su traducción lleva un comentario que apunta aquí.
