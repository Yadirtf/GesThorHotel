# Decisiones de arquitectura (ADR)

Cada decisión cara de revertir queda aquí, numerada, con contexto, alternativas y consecuencias.
Un ADR aceptado no se edita: se reemplaza por otro que lo cite.

| #                                                        | Decisión                                                                                              | Estado   |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| [0001](0001-monolito-modular-con-arquitectura-limpia.md) | Monolito modular con arquitectura limpia                                                              | Aceptada |
| [0002](0002-pila-y-despliegue.md)                        | Pila y despliegue: NestJS en Render, Neon, React en Cloudflare Pages                                  | Aceptada |
| [0003](0003-drizzle-orm.md)                              | Drizzle ORM para el acceso a datos                                                                    | Aceptada |
| [0004](0004-frontend-en-cloudflare-workers.md)           | Frontend como Worker de archivos estáticos (reemplaza esa parte de 0002)                              | Aceptada |
| [0005](0005-multi-empresa-con-rls.md)                    | Multi-empresa y multi-sede con Row Level Security                                                     | Aceptada |
| [0006](0006-composicion-del-frontend.md)                 | Composición del frontend por descriptor descubierto y rutas por archivo                               | Aceptada |
| [0007](0007-paquete-de-dominio-compartido.md)            | Paquete de dominio compartido `@gesthor/dominio` (Dinero, Porcentaje, Resultado)                      | Aceptada |
| [0008](0008-contrato-openapi.md)                         | Contrato OpenAPI desde esquemas zod y cliente tipado generado                                         | Aceptada |
| [0009](0009-outbox-y-colas.md)                           | Outbox transaccional en PostgreSQL y colas con BullMQ sobre Render Key Value                          | Aceptada |
| [0010](0010-workers-de-borde-y-firma.md)                 | Workers de borde con Hono y firma HMAC con el núcleo                                                  | Aceptada |
| [0011](0011-catalogo-de-modulos-y-derechos.md)           | Catálogo de módulos como paquete compartido y derechos por sede                                       | Aceptada |
| [0012](0012-autenticacion-y-sesiones.md)                 | Identidad, autenticación y sesiones con módulo propio                                                 | Aceptada |
| [0013](0013-autorizacion-por-rol-y-sede.md)              | Autorización por rol y sede: permisos como capacidades y roles leídos en cada petición                | Aceptada |
| [0014](0014-transaccion-compartida-entre-modulos.md)     | Transacción compartida entre módulos cuando una regla exige atomicidad                                | Aceptada |
| [0015](0015-datos-personales-del-huesped.md)             | Datos personales del huésped: documento cifrado, huella para buscarlo y autorización versionada       | Aceptada |
| [0016](0016-registro-de-actividad.md)                    | Registro de actividad que nadie edita, copiado de la outbox por disparadores                          | Aceptada |
| [0017](0017-reservas.md)                                 | Reservas: precio por noche congelado, número por sede y reserva sin datos del huésped                 | Aceptada |
| [0018](0018-estado-del-dia-de-las-habitaciones.md)       | Estado del día de las habitaciones, venta de hoy y tablero que se consulta cada 20 segundos           | Aceptada |
| [0019](0019-carga-de-habitaciones-desde-excel.md)        | Carga de habitaciones desde Excel, leída en el dispositivo y creada en cola                           | Aceptada |
| [0020](0020-planes-y-precios-desde-la-consola.md)        | Planes y precios editables desde la consola, con borrador y versiones publicadas que no cambian       | Aceptada |
| [0021](0021-pago-del-plan-con-wompi.md)                  | Pago del plan en la página de Wompi: orden con precio del servidor y estado que solo dice la pasarela | Aceptada |
| [0022](0022-conversion-del-armador.md)                   | Conversión del armador: conteos por día y por paso, sin nada que identifique a nadie                  | Aceptada |
| [0023](0023-cambios-en-vivo.md)                          | Cambios en vivo: un WebSocket que solo avisa qué releer, después de guardar                           | Aceptada |
| [0024](0024-cuenta-de-la-reserva.md)                     | Cuenta de la reserva: el saldo se calcula y lo anotado solo se agrega                                 | Aceptada |
| [0025](0025-reparto-de-la-limpieza.md)                   | Reparto de la limpieza: quién tiene cada habitación hoy; si está hecha lo dice la habitación          | Aceptada |
| [0026](0026-empresas-y-agencias.md)                      | Empresas y agencias: a quién le factura el hotel, su NIT y su crédito                                 | Aceptada |
| [0027](0027-grupos-de-reservas.md)                       | Reservas de grupo                                                                                     | Aceptada |
| [0028](0028-division-de-cuenta.md)                       | División de la cuenta: porcentajes por cargo, sin guardar montos ni nombres                           | Aceptada |
| [0029](0029-devoluciones.md)                             | Devolver dinero: un pago en contra que no anula a nadie, con tope en lo que la cuenta tiene a favor   | Aceptada |
| [0030](0030-caja-por-turno.md)                           | Una caja por persona y sede, contada a ciegas, con motivo por cada diferencia                         | Aceptada |
| [0031](0031-check-in.md) | Check-in: tabla de llegadas que solo se agrega, y con el huésped adentro la estadía solo se alarga | Aceptada |
| [0032](0032-firma-de-llegada.md) | Firma de llegada: puntos y hoja cifrados en PostgreSQL, sin URL, con permiso que la nombra | Aceptada |
| [0033](0033-cuentas-por-cobrar.md) | Lo que debe una empresa: un traslado que no es pago, con tope en toda la cadena | Aceptada |
| [0034](0034-pagos-de-empresas.md) | Lo que paga una empresa: baja su deuda en la sede sin repartirse entre reservas, y entra a la caja | Aceptada |
| [0035](0035-check-out.md) | Check-out: una salida que solo se agrega, con cada cuenta en cero, y desde ahí los cargos no cambian | Aceptada |
| [0036](0036-irse-antes.md) | Irse antes: se acorta la estadía, se pagan las noches que durmió y las demás vuelven a la venta | Aceptada |
| [0037](0037-cambio-de-habitacion.md) | Cambiar de habitación: la misma estadía pasa a la nueva desde hoy, y se anota dónde durmió antes | Aceptada |
| [0038](0038-marcar-sin-senal.md) | Marcar sin señal: la marca dice qué cambio vio y no vale si la habitación se usó después | Aceptada |
| [0039](0039-abrir-sin-senal.md) | Abrir la app sin señal: un trabajador propio que solo guarda archivos y se puede apagar | Aceptada |
| [0040](0040-sesion-tras-respuesta-perdida.md) | La sesión sobrevive a una respuesta perdida: la cookie anterior sirve si la nueva nunca se usó | Aceptada |
| [0041](0041-facturas-con-conta.md) | La factura se le pide a CONTA por un puerto, y solo desde que la sede lo activa | Aceptada |
| [0042](0042-cierre-del-dia.md) | Cerrar el día es revisarlo: lo hace una persona y no detiene al hotel | Aceptada |
| [0043](0043-informes-al-leer.md) | Los informes se calculan al leer, por sede, y dicen qué días son estimados | Aceptada |
| [0044](0044-acceso-de-soporte.md) | El soporte mira un hotel con un acceso aparte, corto y de solo lectura, que el hotel ve en Actividad | Aceptada |
