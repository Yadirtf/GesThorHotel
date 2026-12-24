# ADR-0023: Avisar los cambios en vivo por WebSocket

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #85
- Precisa ADR-0005 §5 y ADR-0012, y cambia la alternativa elegida en ADR-0018.

## Contexto

La #85 pide que un cambio en el calendario se vea en los demás equipos de la sede sin recargar. El tablero de limpieza ya lo
resolvía preguntando cada 20 segundos (ADR-0018). Con dos pantallas abiertas todo el día ese costo se dobla, y 20 segundos
alcanzan para arrastrar una reserva a una habitación que otra persona acaba de vender.

## Opciones

|       | Opción                                    | A favor                                                             | En contra                                                                                 |
| ----- | ----------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A     | Seguir preguntando cada 20 segundos       | Nada nuevo que cuidar                                               | Se decide con datos viejos; el costo crece con cada pantalla                              |
| B     | WebSocket que manda los datos cambiados   | Una petición menos                                                  | Otro camino por donde salen datos, con su propio control de permisos                      |
| **C** | **WebSocket que solo dice «esto cambió»** | **Los datos salen siempre por la ruta HTTP, con sus guardas y RLS** | **Una petición más por cambio**                                                           |
| D     | Eventos del servidor (SSE)                | HTTP normal                                                         | `EventSource` no deja mandar el token en una cabecera: habría que ponerlo en la dirección |

## Decisión

1. **El aviso no lleva datos.** Dice `{"tipo":"cambio","tema":"calendario"}` y la pantalla vuelve a leer por HTTP. Quien
   se colara sabría que algo cambió, nunca qué ni de quién.
2. **Se avisa después de guardar.** `registrarEventos` anota el tema y el ejecutor de la empresa avisa cuando la transacción ya
   terminó. Quien programa un cambio nuevo solo registra su evento, como siempre, y le da un tema en `temas-de-evento.ts`.
3. **Una sola puerta,** `/api/v1/tiempo-real`. No pasa por las guardas de Nest, así que revisa lo mismo ella: origen
   exacto, topes por red, y luego la sesión y el rol con los casos de uso de siempre. Los temas los decide el rol.
4. **El token viaja en el primer mensaje.** En la dirección quedaría en los registros, y la cookie sola no basta: el navegador la manda
   desde cualquier página. Es el único mensaje que se acepta.
5. **Cada conexión dura entre 8 y 10 minutos** y vuelve a entrar. Es lo máximo que alguien sin permiso sigue recibiendo avisos sin datos.
6. **Entre instancias, Redis** (ADR-0012), solo como altavoz. Lo que llega de ahí se valida. Sin Redis, cada instancia
   avisa a sus equipos y los demás se enteran al releer.
7. **Se sigue releyendo, cada 2 minutos** con la conexión viva y cada 20 segundos sin ella. Un aviso se puede perder: es una ayuda, no
   una fuente de verdad. Lo que impide vender dos veces la misma noche sigue siendo la base (ADR-0014).
8. **No cuenta como uso** de un dispositivo compartido (ADR-0018, punto 7), y se suelta con la pestaña oculta.

## Consecuencias

- Topes: 5 conexiones por sesión, 50 por sede, 150 por hotel y 500 por instancia; por red, 60 aperturas por minuto y 20 sin
  autorizar. Al pasarlos, la pantalla sigue funcionando y relee cada 20 segundos. Cada minuto se registra cuántas pasaron de un tope.
- Las que no se han presentado tienen un cupo aparte, de 200. Al llenarse sale la más antigua: la app se presenta apenas abre,
  así que quien abre conexiones y calla no deja afuera a un hotel.
- El aviso va a la sede donde se hizo el cambio. Si en otra sede corrigen el nombre de un huésped, se ve al releer.
- Al desplegar se cierran todas y vuelven a entrar en momentos distintos, para no llegar juntas.
- `ws` es la única dependencia nueva y solo la usa el módulo `tiempo-real`; el CI lo verifica.
- Los trabajos que escriben sin `registrarEventos` no avisan: se ven al releer.
