# ADR-0022: Medir hasta dónde llega quien arma su plan

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #83
- Precisa ADR-0005 §5, ADR-0020 y ADR-0021.

## Contexto

El dueño del producto quiere saber en qué paso se van los hoteles que arman su plan, sin guardar datos personales. También
quiere evitar registros falsos con Turnstile antes de crear una orden.

## Opciones

|       | Opción                                  | A favor                                                      | En contra                                                   |
| ----- | --------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| A     | Una herramienta de analítica externa    | Trae muchos informes                                         | Un programa de terceros en la app, cookies y consentimiento |
| B     | Guardar cada evento con un id de visita | Se puede reconstruir cada recorrido                          | Es un dato que sigue a una persona; crece sin límite        |
| **C** | **Sumar uno por paso y por día**        | **No hay nada que identifique a nadie; cinco filas por día** | **No se sabe si dos pasos son de la misma persona**         |

## Decisión

1. **Conteos por día** en `plataforma.conversion_diaria (dia, paso, veces)`: precios vistos, total visto, «Crear mi cuenta
   gratis», plan enviado por WhatsApp y cuenta creada. No guarda IP, correo, equipo, hora ni el plan elegido. No es de
   ningún hotel: va sin RLS. Son a lo sumo cinco filas por día y no se purgan. Los pagos no se cuentan aquí: ya están en las
   órdenes.
2. **Una vez por pestaña, y solo sin sesión.** El navegador recuerda en `sessionStorage` los nombres de los pasos que ya
   contó. Un hotel que ya entró no es una venta. Quien toca «Ya tengo cuenta» sí aparece como alguien que no siguió.
3. **Dos funciones `SECURITY DEFINER`** del rol `gesthor_conversion`, que no entra a la base ni ve nada más.
   `contar_paso` la puede llamar cualquiera por la API. `leer_conversion` repite la comprobación de operador.
   `gesthor_app` no tiene ningún permiso sobre la tabla.
4. **Contar nunca le quita la base a un hotel.** Todas las visitas suman en la misma fila. Por eso cada instancia hace dos
   conteos a la vez como mucho, espera la fila 200 ms y descarta lo demás. El 204 dice que llegó, no que se contó.
5. **Los números se pueden inflar.** La ruta es pública, con 20 peticiones por minuto y por red. Sirven para orientarse:
   nada automático depende de ellos.
6. **Turnstile antes de la orden:** una orden exige la sesión de un dueño, y crear esa cuenta ya pasa por Turnstile, comprobado en
   el servidor (#153). Pedirlo otra vez al pagar solo estorba. A un dueño invitado lo respalda quien lo invitó.
