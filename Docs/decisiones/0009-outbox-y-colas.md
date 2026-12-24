# ADR-0009: Outbox transaccional en PostgreSQL y colas con BullMQ sobre Render Key Value

- Estado: aceptada (2026-12-09, historia #54, PR #141).

## Contexto

Los módulos se comunican por eventos de dominio y las integraciones (CONTA, Wompi, MinCIT, canales) van en
cola, idempotentes y con registro de intentos. Si un caso de uso guarda su cambio y después publica el evento
en la cola, un fallo entre los dos pasos pierde el evento o publica uno de un cambio que se revirtió.

## Alternativas

**Dónde esperan los eventos**

|       | Opción                                                              | A favor                                                                                                                                                          | En contra                                                                                                                                                         |
| ----- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A** | **Outbox en PostgreSQL + despachador a BullMQ en Render Key Value** | **El evento se guarda en la misma transacción; BullMQ da reintentos con espera, concurrencia y trabajos retrasados; Key Value está en la red privada de Render** | **Otra pieza (Redis) y un despachador por sondeo**                                                                                                                |
| B     | Outbox + cola en la misma PostgreSQL (pg-boss, graphile-worker)     | Una sola dependencia                                                                                                                                             | Sondeo o `LISTEN`, que exige la conexión directa de Neon (el pooler no lo soporta) y la mantiene ocupada; sin límites de velocidad ni prioridades por integración |
| C     | BullMQ con backend PostgreSQL                                       | Sin Redis                                                                                                                                                        | Mismo problema de `LISTEN`; muy nuevo                                                                                                                             |
| D     | Publicar directo a la cola desde el caso de uso                     | Simple                                                                                                                                                           | Pierde o inventa eventos ante fallos: no cumple #54                                                                                                               |
| E     | Cloudflare Queues                                                   | Encaja con los Workers                                                                                                                                           | La API vive en Render; un segundo proveedor en el camino crítico                                                                                                  |

**Qué viaja por la cola**

|       | Opción                                                                           | A favor                                                                                             | En contra                                                                                                                                             |
| ----- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Un trabajo por evento, con la carga, y los manejadores en serie                  | Simple                                                                                              | Quien escriba en Redis inventa eventos de cualquier empresa; los manejadores comparten reintentos y uno lento frena a los demás; la carga ocupa Redis |
| **2** | **Un trabajo por (evento, manejador) con solo ids; el evento se lee de la base** | **Redis no es fuente de verdad; cada manejador reintenta y falla por su cuenta; trabajos livianos** | **Más trabajos y una tabla de entregas**                                                                                                              |
| 3     | Una cola por integración                                                         | Límites de velocidad y concurrencia por proveedor                                                   | Más configuración; se puede llegar desde 2 cuando haga falta                                                                                          |

## Decisión

A y 2.

**Escribir.** Los repositorios llaman `registrarEventos(tx, eventos)` con la `tx` de `ejecutarEnEmpresa`: el
evento queda en `plataforma.outbox` solo si el cambio se confirma. `gesthor_app` solo tiene `INSERT` en
`tipo`, `version`, `carga` y `ocurrido_en`. Un disparador toma empresa, sede y usuario del contexto de la
transacción (nunca del evento) y falla sin contexto: nadie publica a nombre de otra empresa. `Dinero` y
`bigint` se guardan como texto exacto. La carga lleva ids, montos y fechas, nunca datos personales (Ley 1581):
la outbox no tiene RLS y la lee el despachador. Tope de 16 KB.

**Despachar.** Un rol propio, `gesthor_worker` (`DATABASE_URL_DESPACHADOR`), lee los pendientes con
`FOR UPDATE SKIP LOCKED`, crea en `plataforma.entregas` una fila por manejador suscrito en ese momento, encola
`{eventoId, manejador}` con id de trabajo `<evento>__<manejador>` y marca el evento publicado. Si cae antes de
confirmar, el consumidor no encuentra la entrega y reintenta, y el despachador la vuelve a encolar con el mismo
id. Si Redis falla o no responde en 5 s, el evento queda pendiente con espera exponencial (1 s… 5 min) y el
error saneado. El despachador consulta cada 1 s con trabajo y hasta cada 15 s sin él. Ese rol no se salta RLS,
no tiene permisos en tablas de negocio y solo se acepta si es exactamente `gesthor_worker`.

**Procesar.** El consumidor acepta solo `{eventoId, manejador}` (zod estricto) y exige que el id del trabajo
sea el de esa entrega, así que copias o trabajos sembrados fallan sin ejecutar nada. Antes de ejecutar,
reclama la entrega en la base por 10 minutos con un token propio (`en_curso_hasta`, `reclamo_id`): otro trabajo
con la misma entrega la encuentra ocupada y espera, y solo quien tiene el reclamo la cierra, libera o abandona. El evento se lee de la base. Una entrega procesada o abandonada no se repite. Cada intento
queda en `plataforma.intentos_evento` y **los intentos se cuentan en la base**, no en Redis: al 25.º fallo del
manejador la entrega se abandona y se alerta por `ReportadorErrores` (la alerta sale aunque la base falle). La
cola reintenta con espera de 2 s que se duplica hasta 1 h (unas 15 horas en total). Si en todos los intentos de
la cola la entrega no estuvo confirmada o esta instancia no conocía al manejador (como la versión vieja durante
un despliegue), se abandona en el último; una entrega ocupada nunca se abandona desde la cola. Reprocesar una abandonada es una
acción manual, auditada, que se definirá con la consola.

**Reconciliar.** Cada 5 minutos se vuelven a encolar hasta 100 entregas pendientes encoladas hace más de 15
minutos, y se les corre la marca para que la siguiente vuelta revise otras. BullMQ ignora un id que ya existe
aunque el trabajo esté fallido o terminado, así que el reconciliador borra ese trabajo viejo antes de encolar:
la base manda; un trabajo corrupto se borra por id sin frenar al resto del lote. Cubre un Redis que perdió trabajos (el plan gratuito de Key Value no guarda en disco) y un
trabajo fallido o envenenado. Un manejador nuevo no recibe eventos viejos: solo hay entregas para los suscritos
al publicar.

**Contrato para los módulos.** Publican con `registrarEventos` y suscriben en su `onModuleInit` con
`RegistroManejadores.registrar({ nombre: '<modulo>.<reaccion>', tipos, manejar })`; el registro se cierra al
arrancar. El manejador actúa sobre sus datos con `contextoDeEvento(evento)`, que da la empresa, la sede y el
usuario que produjeron el evento. Los tipos son `<modulo>.<hecho>` con `version` para cambios incompatibles.

**Dónde corre.** Dentro del proceso de la API en Render. Sin `DATABASE_URL_DESPACHADOR` o sin `REDIS_URL` no
arranca y los eventos esperan en la outbox. Cuando la carga lo pida se separa en un Background Worker.

**Capas.** Puertos y `ProcesarEntrega` en `compartido/aplicacion/`. BullMQ e ioredis solo en
`compartido/infraestructura/eventos/`; el ejecutor de plataforma solo ahí y en `base-datos/`; los módulos solo
ven `registrarEventos` y `RegistroManejadores` (reglas `colas-solo-en-eventos`,
`ejecutor-plataforma-solo-en-eventos` y `eventos-solo-por-api`).

## Consecuencias

- Hay que crear el Key Value con `maxmemory-policy noeviction` y solo acceso interno. El flujo Despliegue
  activa `gesthor_worker` y pone su URL en Render.
- Entrega al menos una vez y sin orden garantizado: un manejador puede ejecutarse dos veces (si el proceso cae
  entre manejar y marcar, o si tarda más que el reclamo de 10 minutos) y recibir `reserva.cancelada` antes que `reserva.creada`. Debe usar `evento.id` como
  llave de idempotencia con terceros y tolerar el desorden (p. ej. versión del agregado en la carga).
- Renombrar un manejador deja sus entregas viejas sin dueño: se abandonan y alertan tras los intentos de la cola.
- La outbox y las entregas crecen: una historia futura define la retención (la borra el dueño, no los roles).
- Mientras la API esté activa, el sondeo mantiene despierta la base de Neon; con la API dormida (plan gratuito
  de Render) los eventos esperan y no se pierden.
