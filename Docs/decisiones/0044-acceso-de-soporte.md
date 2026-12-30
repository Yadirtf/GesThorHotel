# ADR-0044: El soporte mira un hotel con un acceso aparte, corto y de solo lectura

- **Estado:** Aceptada
- **Fecha:** 2026-12-30
- **Historia:** #118
- Precisa ADR-0012 (sesiones), ADR-0013 (roles por sede), ADR-0015 (datos del huésped) y ADR-0016 (registro de actividad).

## Contexto

Para dar soporte hay que ver el sistema como lo ve el hotel, sin pedirle su contraseña. Quien puede hacerlo podría leer los
datos de todos los hoteles, y la autorización que firma el huésped no nombra a GesThorHotel.

## Opciones

|     | Opción                                              | A favor                         | En contra                                                           |
| --- | --------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------- |
| A   | Una cabecera con el hotel, sobre la sesión de siempre | Poco código                   | Si una petición la olvida, responde el hotel del propio operador    |
| B   | Una sesión más, con su cookie                       | Reutiliza todo                  | Pisa la cookie, exige pertenecer al hotel y dura 30 días            |
| C   | Un acceso aparte, ligado a la sesión del operador, con token propio | Cada petición es de un solo hotel y muere sola | Tabla y funciones nuevas |

## Decisión

Opción C.

1. **Lo abre un operador** con sesión de dos pasos en su propio equipo, que repite contraseña y código. Dura 30 minutos, sin
   prórroga, y hay uno a la vez por persona: abrir otro cierra el anterior.
2. **Vive de la sesión que lo abrió.** Si se cierra, si se retira el nombramiento o si se suspende la cuenta, deja de servir en la
   siguiente petición; un canal de avisos ya abierto (ADR-0023) sigue hasta 10 minutos, sin datos: solo dice que algo cambió. Si el nombramiento se devuelve antes de que la tarea lo cierre, vuelve a servir hasta sus 30 minutos: se acepta.
3. **Solo mira, y solo lo que está en una lista cerrada.** No hay modo con escritura. El rol `soporte` tiene los permisos de
   consulta de `PERMISOS_DE_SOPORTE`, y además la ruta debe llevar `@PermitidoASoporte()`: son GET y una prueba fija la lista exacta.
   Lo demás responde 403. Toda transacción de la petición se abre `READ ONLY` aunque el caso de uso lo olvide, y las respuestas van
   con `no-store`. Las transacciones con `app.soporte` no ven al huésped: la política restrictiva
   `sin_soporte` oculta `huespedes`, `autorizaciones_huesped`, `responsables_datos` y `firmas_llegada` aunque falle todo lo demás.
4. **El hotel lo ve en Actividad**, con el motivo, la entrada y la salida. Dice «Soporte de GesThorHotel», no qué persona: ni como
   autor ni al filtrar por alguien. El registro interno guarda la cuenta.
5. **El motivo no se puede borrar.** La base rechaza textos en blanco, saltos de línea y marcas que cambien cómo se lee.
6. **El fin se anota una sola vez**, con la hora en que dejó de servir: al salir, al vencer o cuando se cerró la sesión con que se
   abrió. Si la API se reinicia antes, lo hace la purga de identidad y puede aparecer hasta una hora después. Al retirar el
   nombramiento no queda una hora guardada: el fin lleva la de cuando se anotó, o la del vencimiento si ya había pasado.
7. **Salir dice de cuál acceso.** Una salida que llega tarde no cierra el que se abrió después; sin decir cuál, cierra el abierto.

## Consecuencias

- **Lo que soporte sí ve de personas:** los nombres del personal del hotel, la razón social de las empresas (sin su NIT, que en una
  persona es su cédula) y el concepto de los consumos, que es texto libre: si alguien del hotel escribió ahí un nombre, se lee.
- Solo `gesthor_sesion` abre y cierra; `gesthor_app` apenas comprueba. Una inyección en un módulo de negocio no abre accesos ni
  fabrica sus eventos.
- `app.soporte` lo fija la API: protege de un error de programación, no de una inyección SQL. Es la garantía de `app.empresa_id`.
- Antes de usarlo con hoteles reales, un abogado debe confirmar que los términos con el hotel lo cubren (Ley 1581).
