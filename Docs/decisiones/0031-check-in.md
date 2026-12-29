# ADR-0031: El check-in anota quién llegó, y con el huésped adentro la estadía solo se alarga

- **Estado:** Aceptada
- **Fecha:** 2026-12-24
- **Historia:** #98
- Precisa ADR-0017 (cancelar y mover), ADR-0025 («durmió alguien») y ADR-0029 (devoluciones, que no cambia).

## Contexto

Hasta ahora la app sabía qué noches estaban vendidas, no quién estaba adentro. Se podía marcar «No llegó» a quien ya dormía en su
habitación, o moverlo desde el calendario. Recepción necesita entregar la llave en pocos toques, y solo de una habitación lista.

## Opciones

|       | Opción                                        | A favor                                              | En contra                                       |
| ----- | --------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------- |
| A     | Una fecha en la reserva                       | Una sola columna                                     | Al deshacerlo se pierde quién y cuándo          |
| B     | Cambiar el huésped de la reserva por el que llega | Un solo nombre                                   | Se pierde a nombre de quién se vendió           |
| **C** | **Tabla `llegadas`; la estadía señala la vigente** | **Deshacer conserva la historia, y la base la usa** | **Hay que mirar dos sitios para decir el nombre** |

## Decisión

1. **`llegadas` solo se agrega.** Lo único que se completa, y una vez, es el huésped que faltaba. `estadias.llegada_id` señala la
   vigente; deshacer la suelta y la fila queda. La hora la pone la base.
2. **Se registra entre el día de entrada y el de salida.** Quien llega antes necesita primero cambiar sus fechas.
3. **La habitación tiene que estar lista:** activa, limpia o inspeccionada, y marcada así después de que saliera el último que la usó.
4. **Desde el día siguiente se pregunta si ya estaba alojado.** Cubre los olvidos y a quienes estaban adentro al publicar esto. A
   quien ya duerme ahí no se le mira la limpieza.
5. **`primera_noche` dice desde cuándo durmió ahí** y puede ser posterior a la entrada. La limpieza la usa; las noches que se cobran no
   cambian. Sin llegada anotada se supone que durmió desde la entrada: un olvido no deja una habitación usada sin limpiar.
6. **Con el huésped adentro la estadía solo se alarga,** y lo garantiza un disparador. Cambiar de habitación es de #103 y salir antes, de
   #102. No se cancela ni se marca «No llegó».
7. **El huésped que llega es de la llegada.** Se muestra ese nombre y, si no lo hay, el de la reserva. Quien no autoriza sus datos se
   aloja igual y queda «Falta registrar al huésped».
8. **Deshacer pide contraseña y un motivo de lista.** Recepción puede durante una hora; después, quien tenga
   `reservas.deshacer_llegada` (dueño y administrador), hasta el día de salida. Hacer el check-in sí se puede con PIN.
9. **La devolución no se afloja (ADR-0029, punto 3):** quien quisiera quedarse con el dinero es justo quien no anotaría la llegada.

10. **Si al final no se quedó, la habitación queda sucia** en la misma transacción. Y confirmar que una habitación sigue limpia queda en
    la actividad: es quien responde por entregarla.

11. **La cédula se lee en el equipo de quien atiende.** La foto no se guarda ni sale de ahí, y del código solo se usan el número, los
    nombres y los apellidos: la huella y lo demás se descartan al leerlo. El lector es `@zxing/library`, en JavaScript: uno en
    WebAssembly obligaría a aflojar la política de seguridad de la página. Se baja solo al abrir la cámara y corre
    en su propio hilo, para que un código dañado no congele la pantalla. Va en la 0.21.3 porque las
    siguientes piden Node 24.
12. **Leer no es autorizar ni elegir.** Se busca a la persona por su número y se confirma; si es nueva, el registro sale lleno y la
    autorización se pregunta igual. Si lo escrito no es de esa cédula no se llena nada: se ofrece empezar de nuevo con ella, para no mezclar a
    dos personas.

13. **La franja `<<<` de la cédula digital y del pasaporte la lee un lector propio,** también en JavaScript y en el mismo hilo. Los
    disponibles usan WebAssembly o están sin mantenimiento. Busca los renglones, endereza cada signo y lo reconoce con una red pequeña
    (23 KB) entrenada con letras dibujadas por computador, nunca con documentos de personas. Solo entrega lo que cuadra con los dígitos de
    control de la norma OACI 9303 y se ve igual en dos imágenes. Los guiones del entrenamiento están en `Docs/herramientas/lector-franja`.
14. **De la franja sirven la cédula de ciudadanía y el pasaporte de cualquier país, de un adulto.** No trae tildes ni eñes, y corta los
    nombres largos: la pantalla pide corregirlos.

## Consecuencias

- Riesgo aceptado: recepción puede deshacer un check-in en la primera hora y luego marcar «No llegó». Con no anotar nunca la llegada
  logra lo mismo; las dos cosas quedan en la actividad con su autor.
- «Ya estaba» solo vale desde la noche siguiente a la de entrada, y la noche termina a las 5:00.
- Mientras se publica, la API anterior responde 500 si intenta cancelar o mover a quien ya llegó: los datos quedan a salvo.
- El id lo genera la app: reintentar no registra dos llegadas.
- La versión anterior de la API sigue funcionando mientras se publica: no lee nada de esto, y la base le impide mover a quien llegó.
- Reglas para #102 y #103: el check-out acorta la estadía y el cambio de habitación la parte; los dos deben ampliar el disparador.
- Una sede desactivada no se comprueba al llegar: solo se desactiva sin reservas activas.
- Acompañantes, menores y los datos de la tarjeta de registro esperan a #37.
- La Registraduría no publica cómo es el código de la cédula amarilla: las posiciones son las de los lectores conocidos y ante una duda no
  se lee. Tampoco publica en qué lugar de la
  franja va el número de la persona: se toma del dato opcional del segundo renglón, y si no son cifras no se lee.
- El código no trae una firma que se pueda comprobar aquí: leerlo no prueba que la cédula sea auténtica. Por eso se pide compararla.
