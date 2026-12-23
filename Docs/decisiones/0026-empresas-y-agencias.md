# ADR-0026: Empresas y agencias a las que factura el hotel

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #92 (entrega 1; las otras dos son el huésped con su empresa y la tarifa de convenio)

## Contexto

Muchos hoteles hospedan a trabajadores o viajeros de una empresa o una agencia que paga después. Hay que saber a quién se le
factura, a dónde se le cobra y cuánto plazo tiene. De estos datos dependerán trasladar el saldo a la cuenta de la empresa (#101) y
la factura (#107), así que cambiarlos después sale caro.

## Decisión

1. **Módulo y tabla `companias`, llave `compania_id`.** `empresa_id` ya es el hotel que usa GesThorHotel; dos cosas distintas con el
   mismo nombre acaban en una fuga entre clientes. En pantalla se dice «empresa», que es como hablan los hoteles.
2. **Son de toda la cadena,** sin `sede_id`: el NIT y el crédito no cambian de una sede a otra.
3. **El NIT es obligatorio, único por hotel y no se corrige,** ni desde la app ni con permisos de la base. Un NIT equivocado se archiva
   y se registra de nuevo: lo que ya se facturó queda a ese NIT. El dígito de verificación no se guarda, se calcula.
4. **Se archivan, no se borran,** y se pueden volver a usar.
5. **Crédito: un plazo de 1 a 90 días y un tope opcional.** Sin plazo, paga al salir. Sin tope es válido, pero la pantalla y Actividad
   lo dicen. Todavía no limita nada: lo aplicará #101.
6. **Las manejan el dueño y el administrador** (`companias.gestionar`), siempre con contraseña. El administrador de una sede cambia un
   crédito que vale para todas; queda en Actividad. Antes de #101 hay que confirmar si el crédito lo cambia solo el dueño.
7. **Lista sin cursor:** hasta 50, «hay más» y un buscador. Un hotel tiene decenas; el tope de 1.000 solo frena abusos y una carrera
   puede pasarlo por pocas.
8. **Los eventos llevan el id, los campos cambiados y el crédito,** nunca el nombre, el NIT ni el contacto. Como el id lo elige quien
   registra, Actividad busca su nombre aparte del de sedes, tipos y personas.
9. **No se pide** el nombre de la persona de contacto (es un dato personal que necesitaría autorización), la dirección ni el régimen:
   ninguna historia los usa todavía.

## Consecuencias

- El contacto de una empresa puede ser el de una persona natural con NIT. Por eso no sale en eventos ni en el registro.
- Quien escriba el dígito de verificación pegado al NIT, sin guion, recibe un aviso en pantalla, pero la API lo acepta: hay NIT
  legítimos de 10 cifras.
- Los plazos máximos entre empresas (Ley 2024 de 2020) están por confirmar con un abogado.
