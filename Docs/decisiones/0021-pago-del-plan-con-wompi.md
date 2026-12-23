# ADR-0021: Pago del plan en la página de Wompi

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historias:** #75 (depende de #57, #60 y #219) y #76
- Precisa ADR-0005 §5, ADR-0011 («El precio») y ADR-0020 («Pendiente para #75»).

## Contexto

Un hotel arma su plan y debe poder pagarlo solo. El navegador no es de fiar: puede cambiar el precio, decir que pagó o
traer la transacción de otro. Tampoco lo es el momento: la persona puede cerrar la pestaña justo al pagar.

La historia pedía abrir el *widget* de Wompi. El widget es un programa de un tercero que corre dentro de la app, con la
sesión del dueño abierta: podría leer todo lo que él ve.

## Opciones

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| A | Widget de Wompi dentro de la app | No se sale de la página | Hay que permitir en la CSP un programa de terceros con la sesión abierta |
| B | Cobrar por la API de Wompi con un formulario propio | Todo se ve como la app | La tarjeta pasaría por nuestra página: obliga a cumplir mucho más de PCI DSS |
| **C** | **Checkout Web: ir a la página de Wompi y volver** | **Ningún programa ajeno en la app; la tarjeta nunca nos toca; la CSP no cambia** | **Se sale de la app un momento** |

## Decisión

1. **Se paga en la página de Wompi** con un enlace firmado por el servidor. Cumple lo que pedía la historia: la referencia
   y la firma de integridad se generan en el servidor. El navegador solo le agrega a dónde volver, y antes de salir
   comprueba que el enlace sea de `https://checkout.wompi.co`.
2. **La orden** (`ordenes_plan`, `orden_plan_sedes`) es de la empresa, con RLS. Guarda qué se contrató: número de oferta,
   plan, versión del catálogo, sedes con sus habitaciones y módulos, y el subtotal, el IVA y el total que calculó el
   servidor. Un precio en el cuerpo da 400. No guarda NIT, nombre ni correo: ya están en el registro.
3. **Se contrata lo que se vio.** La petición dice el número de la oferta. Si ya hay otra, responde 409 y se vuelve a
   armar el plan. Se comprueba al crear la orden y otra vez al pagar.
4. **Un pago** (`pagos_plan`) por cada referencia, que nace en el servidor y vence a los 30 minutos. Reintentar usa el
   mismo mientras sirva, y no se abre otro si alguno está en proceso. Wompi no deja reutilizar la referencia de una
   transacción completada: tras un rechazo se abre otro.
   - **Idempotencia:** el id de la orden lo crea el navegador. Repetir el mismo pedido devuelve la misma orden, y el mismo
     id con otro plan da 409.
5. **El estado sale de preguntarle a Wompi** con la llave privada. Lo que trae el navegador es solo la pista de qué
   transacción mirar. Se comparan referencia, monto y moneda; si algo no cuadra no cambia nada y se avisa.
   Esta consulta es solo una lectura, con 5 segundos de tope y fuera de toda transacción: es la excepción a la regla de
   ir en cola con registro de intentos. El aviso de Wompi (#76) sí va en cola.
6. **Nada se borra y todo avanza.** Un pago va de creado a pendiente, rechazado, aprobado y anulado. Una orden va de
   pendiente a pagada y a anulada, y no puede quedar pagada sin un pago aprobado. Lo exigen disparadores
   `ENABLE ALWAYS`, no solo el código.
7. **Solo el dueño paga** (`suscripcion.pagar`), con su contraseña: no con PIN.
8. **Solo llaves de prueba.** El código rechaza las llaves reales hasta que exista la activación (#82) y un contador
   confirme el IVA. Mientras tanto, en la app solo ve el botón el operador, pero la API la puede usar cualquier dueño. Por
   eso cada pago guarda su `modo` (`prueba` o `real`), que también va en el evento: **#82 solo activa lo real**. Sin llaves, o con llaves a medias, el pago
   queda cerrado y la API arranca igual.

9. **El nombre del plan se lee de la oferta publicada.** `cobros` hace una sola consulta de solo lectura a
   `plataforma.oferta_planes`, a la que ya apunta su llave foránea: copiar el nombre lo repetiría.

## Los avisos de Wompi (#76)

10. **Los recibe un Worker aparte**, `workers/wompi-eventos` (ADR-0010): sigue en pie si la API está caída o arrancando.
    Comprueba la firma del evento con el secreto de eventos, en tiempo constante, lo guarda y responde 200. No espera a la
    API. Un evento sin firma válida no se guarda; uno válido de otro tipo se acepta y se ignora.
11. **Un Durable Object por evento**, con nombre igual a su checksum y su transacción: el mismo evento no entra dos veces. Wompi no manda un
    id de evento, y el checksum cubre la transacción, su estado, el monto y la hora. Guarda el evento crudo y cada intento;
    es el registro de intentos, y por eso no hay otra tabla en la base. **Se borra a los 30 días** porque trae datos de
    quien paga.
12. **Entrega con reintentos**: enseguida, al minuto, a los 2, 5, 15 y 30, y después cada vez más espaciado, hasta 72 horas.
    Al acabarse el plazo queda un `error` en los registros. La alarma siguiente se pone antes de cada intento.
13. **A la API solo le llega el id de la transacción**, firmado, en `POST /api/v1/borde/wompi/transacciones`. La API le
    pregunta a Wompi (punto 5): ni el orden en que lleguen los eventos ni lo que digan cambia el resultado. Responde 200 si
    no hay que insistir y 503 si Wompi no contestó o la da todavía en proceso.
14. **De quién es el pago** se sabe por la referencia que devuelve Wompi. Como no hay sesión, `plataforma.referencias_pago`
    la une a su empresa, orden, sede y cuenta. La llena un disparador al abrir el pago y solo la leen dos funciones de
    `gesthor_cobros`, un rol que no entra ni llega a ninguna tabla de negocio. No tiene RLS: se consulta
    antes de saber la empresa, y ningún rol de la app puede leerla ni escribirla. Repite la orden del pago para no necesitar
    otra lectura; ninguna de las dos cambia. Precisa ADR-0005 §1. Desde ahí todo corre
    con RLS, a nombre de quien abrió el pago.

## Consecuencias

- Pagar **todavía no activa nada**: lo hace #82, con el evento `cobros.orden-pagada`. La pantalla no lo promete.
- Si alguien paga y no vuelve a la app, el aviso de Wompi (#76) deja la orden pagada. Desde ese momento no se puede abrir
  otro pago. Si aun así se cobran dos, la orden queda pagada una vez y se avisa para devolver el otro.
- **Pendiente antes del cobro real (#226):** una devolución que Wompi todavía muestre como aprobada; ver y reenviar desde
  la consola los eventos sin entregar; y que «hay que devolver» quede guardado y no solo avisado.
- **Al pasar a llaves reales** hay que cambiar a la vez lo que aceptan la API (`llaves-pasarela.ts`) y el Worker
  (`composicion.ts`), y registrar la URL de eventos también en el modo real de Wompi.
- Un cobro sobre una orden ya pagada o ya devuelta no la cambia, y se avisa para devolver ese dinero. Quién y cómo
  lo devuelve se decide antes del cobro real.
- **Pendiente para #82:** que una empresa no pague dos órdenes distintas; conservar el plan al pasar por el registro y la
  entrada; y mostrar el botón a todos los dueños.
- **Pendiente antes del cobro real:** publicar la oferta debe pedir otra vez el código de verificación (#224).
