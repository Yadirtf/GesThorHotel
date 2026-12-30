# ADR-0041: La factura se le pide a CONTA por un puerto, y solo desde que la sede lo activa

- **Estado:** Aceptada
- **Fecha:** 2026-12-30
- **Historia:** #44 y #107
- Precisa ADR-0009 (colas), ADR-0024 (cuenta), ADR-0029 (devoluciones), ADR-0033 (empresas) y la primera consecuencia de ADR-0035.

## Contexto

GesThorHotel no emite facturas electrónicas: lo hará CONTA, otro producto que se desarrolla en paralelo y aún no publica su API.
Mientras tanto cada hotel factura en su sistema de siempre. Guardar «pendientes» que después se emitan solos haría facturas dobles.

## Opciones

|       | Opción                                                  | A favor                                                      | En contra                                                 |
| ----- | ------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------- |
| **A** | **API REST desde nuestra outbox, y webhooks de vuelta** | **Reintentos ya resueltos; ninguno conoce la base del otro** | **Hay que cuidar una llave, una firma y la conciliación** |
| B     | Una cola compartida                                     | Desacopla en el tiempo                                       | Une dos productos por su infraestructura                  |
| C     | Un adaptador temporal a otro proveedor                  | Se emitiría antes                                            | Otro contrato, y datos personales a otro tercero          |

## Decisión

1. **La A.** Mientras no haya API, un adaptador responde «pendiente de integración»: nada se guarda ni se envía, y el check-out no
   espera a nadie.
2. **El puerto** es `ProveedorFacturacion`, en `folios/aplicacion`. Hoy solo dice si hay integración, porque nadie llamaría a lo demás:

   ```ts
   interface ProveedorFacturacion {
     readonly integracion: 'pendiente' | 'lista'; // #107: solo «pendiente»
     emitir(solicitud: SolicitudDeFactura): Promise<Respuesta>; // #108
     consultar(facturaId: string): Promise<Respuesta>; // #108
     acreditar(nota: SolicitudDeNota): Promise<Respuesta>; // #113
   }
   // Respuesta: recibida | emitida { numero, cufe } | rechazada { codigo }
   ```

3. **El estado de hoy se deduce** del check-out, la cancelación y los cargos. No hay tabla: una fila sin lector sería justo la factura
   doble del futuro.
4. **Cada sede tendrá una fecha de activación (#108), no retroactiva.** Cuenta el primer check-out de la reserva, aunque se deshaga y se
   repita, o el momento de la cancelación; si hubo los dos, lo primero. Lo anterior se factura donde siempre. La fecha es futura, no se
   mueve hacia atrás, y la pone solo el dueño, con contraseña y anotado en Actividad.
5. **Se pide en la transacción del check-out,** después de confirmar a quién y cuánto. CONTA nunca frena la salida del huésped.
6. **Estados desde #108:** `por_enviar → enviada → emitida | rechazada`; `por_enviar → descartada`; `emitida → acreditada`. Corregir una
   rechazada crea otra. Un aviso repetido o en desorden no devuelve el estado. Un webhook no trae el estado: solo dice que se vuelva a
   `consultar`, y la empresa y la sede salen de la factura guardada, nunca de su cuerpo.
7. **Deshacer el check-out** con la factura `por_enviar` la descarta; `enviada` o `emitida`, se impide hasta tener una nota crédito por
   el total; `rechazada`, se puede. El envío la pasa de `por_enviar` a `enviada` y lo confirma antes de
   llamar, así que deshacer y enviar no ganan los dos. Una que quedó `enviada` sin respuesta se consulta y se reenvía.
8. **Una factura por cuenta con cargos** (ADR-0028), y ninguna cuenta con dos vigentes. En cero, ninguna. Se congelan sus renglones, sus
   valores y quién compra. **La llave de idempotencia es el id de la factura,** no el del evento: reprocesar con otro evento no emite dos.
9. **Compra** la empresa a la que se le pasó la cuenta (ADR-0033); si no, en la 1, el huésped, y en las demás, consumidor final salvo que
   se elija a alguien. Con PIN no se elige ni se nombra a quien compra; el número, el CUFE y el PDF piden contraseña.
10. **A CONTA viaja lo mínimo:** documento y nombre, o NIT y razón social; clase, cantidad y valor. Nunca el celular, la firma ni lo que
    se escribió a mano en un consumo. A la empresa no se le nombra al huésped. La outbox lleva solo ids. Al marcarla
    `enviada` se guarda cifrada (ADR-0015) la copia de lo que se manda, y los reintentos mandan esa: si alguien corrige un nombre entre
    dos intentos, CONTA no recibe otro contenido con la misma llave.
11. **Los impuestos son de CONTA:** responsabilidad, zona, tarifas, bases, redondeo, numeración y DIAN. GesThorHotel dice qué vendió, el
    valor con impuestos y si quien compra vive en el exterior (#106). Si el total no coincide al centavo, CONTA rechaza sin emitir.
12. **Eventos:** `folios.factura-solicitada`, `folios.factura-emitida`, `folios.factura-rechazada` y `folios.nota-credito-emitida`.
13. **Si CONTA no responde,** el estado queda a la vista y se reintenta como en ADR-0009. Tras un tiempo agotado, primero `consultar`:
    pudo haberla emitido. Al agotar los reintentos se alerta y se retoma con la misma llave. De un
    error se guarda su código, nunca el texto de CONTA. La contingencia de la DIAN es de CONTA.
14. **La factura es de los cargos, no de los pagos:** desde que se pide, anular un pago o devolver dinero no la cambia. Con una vigente,
    y hasta la nota crédito, no se divide la cuenta, no se anulan consumos ni se pasa o se deshace el traslado a una empresa, tampoco en
    una reserva cancelada.
15. **Cancelar con cobro** lleva una por cuenta, cuando no deba nada. **En un grupo,** cada reserva la suya; la consolidada (#113) las
    reemplaza, no se suma a ellas: exige la nota crédito de cada una ya emitida.

## Lo que CONTA debe exponer

- Una credencial por hotel que factura, atada a su NIT y al ambiente, que se pueda cambiar; y un ambiente de pruebas.
- Emitir con llave de idempotencia, que no vence: igual contenido, igual respuesta; contenido distinto, 409.
- Consultar por esa misma llave.
- Nota crédito que se refiera a la factura.
- Un webhook con HMAC del cuerpo tal como llega, id único, fecha y versión.
- El perfil tributario del hotel, y calcular sin emitir.
- Errores con un código estable; el PDF y el QR.

## Consecuencias

- Hasta #108, la cuenta dice que la factura se hace en el sistema de siempre. La app no sabe si ya se hizo: al deshacer un check-out
  solo puede recordarlo.
- #108 guarda la credencial cifrada, con RLS por empresa y fuera de la outbox y los registros; compara la firma en tiempo constante y
  rechaza avisos viejos o repetidos; y tiene un índice único que impide dos facturas vigentes de una cuenta.
- Hasta #108, en una cancelada el estado vuelve a «nada que facturar» si se anula el pago del cobro, y sale también en salidas ya
  facturadas afuera: por eso la pantalla dice dónde se hace, no que falte hacerla.
- #107 no recoge las salidas anteriores, contra lo previsto en ADR-0035: lo impide el punto 4.
- Ninguna sede se activa hasta tener la nota crédito (#113) y poder ver los rechazos (#114).
- #108 crea las tablas, con la factura y sus cuentas aparte, para que la consolidada no obligue a migrar. Los intentos ya se guardan en
  `plataforma.intentos_evento`: no se duplican.
- Antes de activar falta: la clase de cada consumo, que hoy es texto libre; el correo de quien compra, que pide otra versión del texto de
  autorización; y que un contador y un abogado de datos confirmen tarifas, cobros por cancelar y el envío de datos a CONTA.
- La tarifa de quien vive en el exterior cambia lo que se cobra, así que se sabe antes del pago y no al facturar: #106 y #108 se diseñan
  juntas.
- Riesgo aceptado: si se envía al instante, un error de recepción cuesta una nota crédito. Esperar dejaría al huésped sin factura al
  salir.
