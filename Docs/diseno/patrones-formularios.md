# Patrones de formulario

## 1. Antes de diseñar: qué se pide

Cada campo responde tres preguntas, por escrito, en la ficha de la pantalla:

1. **¿Quién usa este dato y cuándo?** Una regla de negocio, un documento fiscal o una pantalla que
   ya existe o que está en la historia. «Puede servir después» no es respuesta.
2. **¿Ya existe en otro lugar?** Si otra historia lo administra (habitaciones en el inventario, plan
   en el catálogo), aquí no se pide: se duplicaría y quedaría desactualizado.
3. **¿Se puede deducir?** El dígito de verificación del NIT, la ciudad única de un departamento, la
   zona horaria de la sede: el sistema los calcula y la persona no los escribe.

Si un campo no pasa las tres, no va. Menos campos es menos abandono y menos datos que proteger.

## 2. Estructura

- Formulario corto (hasta 4 campos, como entrar): una `Tarjeta`, campos uno debajo del otro y el botón
  a lo ancho.
- Formulario largo: `SeccionFormulario` numeradas, cada una con un título y una frase de por qué se
  piden esos datos. Campos cortos relacionados lado a lado con `FilaCampos` (departamento y ciudad,
  fechas de llegada y salida).
- Pie: `BarraAcciones fija` con `ProgresoFormulario`, para que el botón nunca quede fuera de la vista.
  Dentro de una `Tarjeta`, la tarjeta va con `pb-0` y la barra con `pb-(--relleno-tarjeta)`: así llega a
  los bordes. Con barra fija, el foco tras un error se mueve después de pintar el resumen (si no, el
  campo queda tapado por la barra), y `html` reserva espacio con `scroll-padding-block`.
- Más de unas 12 preguntas o decisiones distintas: pasos, con progreso visible y sin perder lo escrito
  al volver atrás.
- Orden: lo que la persona tiene a mano primero; lo sensible (contraseña) al final.

## 3. Campos

- Etiqueta visible siempre (nunca solo marcador de posición). Si todos son obligatorios, se dice una
  vez arriba; si no, se marca lo opcional.
- Ayuda bajo el campo cuando hay duda de formato, y ayuda viva cuando confirma lo escrito (NIT con su
  dígito de verificación).
- Teclado y autocompletado correctos: `inputMode`, `autoComplete`, `type="email"`, `autoCapitalize="none"`.
- Formatos colombianos: NIT con DV calculado, pesos con separador de miles, fechas `dd/mm/aaaa`,
  teléfonos +57, departamento y municipio de la DIVIPOLA (nunca texto libre).
- Listas nativas (`CampoSeleccion`) hasta unas 30 opciones o cuando la lista del sistema ayuda (celular).

## 4. Validación

| Momento | Qué pasa |
| --- | --- |
| Al escribir | Solo ayuda viva; nunca un error mientras la persona aún escribe |
| Al salir del campo | Error si escribió algo inválido |
| Al enviar | Error en cada campo, `Aviso` resumen arriba con enlace a cada uno y foco en el primero, ya pintado el resumen |
| Respuesta de la API | El error del servidor se pinta en su campo y se borra en cuanto se corrige |

El dominio del frontend valida lo mismo que la API (misma regla, mismo mensaje). La API vuelve a
validar todo: el frontend ayuda, el backend decide.

## 5. Envío

- El botón pasa a `cargando` con su verbo en gerundio; un segundo toque no envía de nuevo.
- Sin conexión o error del servicio: `Aviso` que toma el foco, lo escrito intacto y reintento posible.
- Éxito: se reemplaza el formulario por la confirmación con el siguiente paso, o se vuelve a la lista
  con un aviso. Nunca un formulario vacío sin explicación.
- Excepción: en un dispositivo compartido, tras 15 minutos sin uso la sesión se cierra y lo que no se guardó se pierde a
  propósito (ADR-0012). Se avisa un minuto antes y se dice al volver a entrar.
