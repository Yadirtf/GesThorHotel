# ADR-0040: La sesión sobrevive a una respuesta perdida

- Estado: aceptada (2026-12-29, issue #282).
- Precisa ADR-0012 («Cómo se corta una sesión robada» y «Gracia de 30 s»).

## Contexto

Renovar la sesión cambia la cookie. Si la API la cambió y la respuesta no llegó (un piso sin señal, un ascensor), el
navegador sigue con la cookie anterior. Pasados 30 segundos eso se tomaba como un robo y se cerraba la sesión: justo a
quien trabaja con mala señal, y sin que pueda volver a entrar hasta tenerla.

## Alternativas

- **Alargar la gracia.** No arregla nada: dentro de la gracia solo se pide reintentar, porque el par nuevo no se guarda.
- **Guardar el par emitido para repetirlo.** Obliga a guardar la cookie en claro.
- **No rotar.** Se pierde la señal que delata una cookie robada.
- **Aceptar la anterior mientras la que la reemplazó no se haya usado.** Elegida.

## Decisión

- La cookie anterior vuelve a servir si se cumplen las tres: es la última que el navegador tuvo con seguridad, su
  reemplazo **nunca se usó**, y no ha pasado **una hora** desde que se cambió. Se emite un par nuevo; el que se dio por
  perdido queda como usado.
- «Se usó» es renovar con ella **o hacer cualquier petición con el token que llegó en la misma respuesta**. Por eso el
  token lleva `rot`, cuántas veces se había renovado la sesión. Cuando la app renueva sola, la confirma
  enseguida con `POST /sesion/confirmar`, que no cuenta como uso en un equipo compartido.
- Cada rotación que se da por perdida queda anotada. Si aparece su cookie, o una petición con su token, aunque se haya
  renovado varias veces después, hay dos navegadores con la misma sesión: se
  cierra con motivo `reuso`.
- La gracia de 30 segundos sigue igual y vale también después de recuperar, para que dos pestañas no se cierren entre sí.
- Una hora cubre un rato largo en un piso sin señal. No alarga nada más: siguen las 12 horas sin uso, los 30 días y los
  15 minutos de un equipo compartido.
- Salir con una cookie ya usada cierra la sesión, sin el límite de 30 segundos que tenía.

## Consecuencias

- **Qué gana quien robó una cookie ya cambiada:** nada si la persona siguió usando la app, porque su cookie nueva está
  confirmada y el robo cierra la sesión, como antes. Si la persona renovó y no hizo ninguna otra petición, la robada
  sirve hasta que ella haga la siguiente o renueve (la app abierta renueva cada 9 minutos); ahí se cierra para los dos.
  Si cerró la app sin salir, puede durar hasta que vuelva.
- Una respuesta que llega después de que otra pestaña recuperó puede cerrar una sesión honesta. La app corta cada
  petición a los 10 segundos, así que es raro; antes también se cerraba.
- Quien roba la cookie **vigente** ya podía usarla antes de este cambio.
- Pasada la hora se cierra como antes y hay que volver a entrar.
- Un token de la API anterior no trae `rot` y no confirma: durante el despliegue la ventana puede quedar abierta una vez,
  como máximo una hora.
- Cada renovación agrega una petición y una escritura por clave primaria.
