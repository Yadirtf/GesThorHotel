# ADR-0025: El reparto de la limpieza vale por el día y no guarda si está hecha

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #89
- Precisa ADR-0012 (qué se abre con PIN), ADR-0013 (rol nuevo), ADR-0014 (pares nuevos) y ADR-0018 (quién cambia el estado).

## Contexto

La #89 pide repartir las habitaciones entre camareras, a mano o con una sugerencia por piso, y que cada camarera vea solo las
suyas. El estado de cada habitación ya existe (#81), y dónde durmió alguien lo dicen las noches vendidas (#73).

## Opciones

|       | Opción                                                           | A favor                      | En contra                                                         |
| ----- | ---------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------- |
| A     | Una tarea con su propio estado (pendiente, hecha)                | Se consulta sola             | Dos sitios dicen si está limpia, y tarde o temprano no coinciden  |
| B     | Una camarera fija por habitación                                 | No hay que repartir cada día | Los turnos cambian; quien descansa dejaría habitaciones sin nadie |
| **C** | **Quién la tiene cada día; si está hecha lo dice la habitación** | **Un dato, un sitio**        | **Hay que repartir cada día: por eso la app lo propone hecho**    |

## Decisión

1. **Módulo `limpieza`**, que depende de `habitaciones`, `reservas` y `empresas`, nunca al revés. Comparte su transacción con los dos
   primeros (ADR-0014): repartir puede cambiar el estado de una habitación, y los dos cambios quedan juntos o ninguno.
2. **Una fila por habitación y día.** Quitarle la persona la deja sin nadie, pero no la borra: dice que ya entró al reparto de ese día.
3. **Quien ya no trabaja en la sede se lee como nadie.** No hay que limpiar repartos al dar de baja o cambiar un rol.
4. **Donde durmió alguien se vuelve a limpiar.** La primera vez que una habitación entra al reparto del día, si alguien durmió en
   ella y nadie cambió su estado hoy, pasa a sucia. Pasarla de una persona a otra no la ensucia. La hora del último cambio la pone la
   base, para que también la lleve la versión anterior de la API durante el despliegue. Lo marcado antes de las 5:00 a. m. no
   cuenta como de hoy: es la habitación que se le entregó limpia a quien llegó de madrugada.
5. **Rol `camarera`** con un solo permiso, `limpieza.propias`: ve y marca lo suyo de hoy, solo entre sucia y limpia. No ve el tablero,
   el calendario ni nada de huéspedes. Una habitación ajena responde como si no existiera.
6. **Reparten el dueño, el administrador y el ama de llaves** (`limpieza.asignar`). El ama de llaves también puede recibir. Las cuatro
   rutas se abren con PIN: es trabajo del turno y no toca dinero.
7. **La sugerencia la calcula la app** con lo que ya leyó, y nada se guarda hasta confirmarla. El servidor comprueba cada persona y cada
   habitación. Cada cambio dice a quién se veía: si otra persona repartió antes, no se guarda ninguno.
8. **Los repartos van de uno en uno por sede,** y después retienen las habitaciones por id. Marcar no toma ese turno: retiene solo su
   habitación y mira de quién es con el candado puesto. Así quien limpia no deja esperando a quien reparte.

## Consecuencias

- La sugerencia reparte por cantidad, no por esfuerzo: una suite cuenta igual que una sencilla.
- «Durmió alguien» sale de lo vendido. Cuando exista el check-in (#98) debe salir de quién llegó de verdad.
- Repartir entre la medianoche y las 5:00 a. m. ensucia una habitación limpia que espera a quien aún no llega. El cierre del
  día no lo corrige (ADR-0042): va en una historia aparte.
- El check-out (#102) dejará sucia la habitación; el punto 4 sigue cubriendo a quien sigue hospedado.
- Quedan unas 365 filas por habitación al año. Se consulta siempre por el día, que va en la llave.
- El dueño no recibe habitaciones: no tiene rol en una sede.
