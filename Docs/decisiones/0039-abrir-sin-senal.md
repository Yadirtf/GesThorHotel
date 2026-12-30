# ADR-0039: La app se abre sin señal con un trabajador propio que solo guarda archivos

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Historia:** #104
- Completa ADR-0038.

## Contexto

Quien limpia puede marcar sin señal con la app abierta (ADR-0038). Si el celular la cierra en un piso sin señal, no vuelve a abrir.
Un _service worker_ lo resuelve, pero uno mal hecho deja una versión vieja en los celulares sin forma de quitarla.

## Opciones

|       | Opción                                           | A favor                                                | En contra                                                           |
| ----- | ------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------- |
| A     | Una librería (Workbox)                           | Muy usada                                              | Una dependencia más con control de cada página, para un solo caso   |
| B     | Guardar también las respuestas de la API         | Todo se vería sin señal                                | Datos de huéspedes en el celular, sin aislar por persona ni por sede |
| **C** | **Uno propio, corto, que guarda solo archivos** | **Se lee completo y no toca datos; se puede apagar** | **Hay que mantenerlo y probarlo**                                   |

## Decisión

1. **Guarda solo archivos iguales para todos:** la página, la entrada, los estilos, las letras y las pantallas `/`, `/limpieza` y
   `/entrar`. Nunca responde por la API, Turnstile, Sentry ni `/hoteles`.
2. **Con señal, la página viene de la red.** La guardada sale si no hay red, si responde 5xx o, solo en esas tres pantallas, si tarda
   más de 4 segundos.
3. **Se instala todo o nada.** Si un archivo falta, Cloudflare responde la página con 200: por eso se mira el tipo. Si la página es de
   otra versión, tampoco se instala.
4. **Conserva la versión anterior** para las pestañas que quedaron abiertas al publicar.
5. **Se registra solo al ver «Tus habitaciones» en un equipo propio.** A los demás no les sirve.
6. **La lista de hoy se guarda aparte,** sin decir quién sale ni quién durmió, nunca en un dispositivo compartido. Se borra al salir, al
   terminar la sesión, al entrar otra persona o al cambiar de sede, y no se muestra al día siguiente.
7. **Sin señal no se sabe si la sesión sigue viva:** la app muestra esa lista y deja marcar. Nada sale hasta recuperar la sesión de quien
   la marcó.

## Cómo se apaga

Poner la variable de GitHub `SIN_SENAL_APAGADO` en `true` y desplegar: `/sw.js` pasa a borrar lo guardado y quitarse. **Nunca se borra
`sw.js`:** los celulares seguirían con el que tienen.

## Consecuencias

- Quien tenga el celular desbloqueado y sin señal ve qué habitaciones le tocaban hoy a su dueño, aunque la sesión ya haya vencido.
- La primera vez descarga la app completa: conviene abrirla una vez con buena señal.
- En iPhone, la app instalada no comparte sesión con Safari: hay que entrar una vez en ella, con señal.
- Cerrar la app no pierde lo marcado, pero nada se envía hasta volver a abrirla: Safari no tiene envío en segundo plano.
