# ADR-0010: Workers de borde con Hono y firma HMAC con el núcleo

- Estado: aceptada (2026-12-14, historia #57, PR 147).

## Contexto

Los microservicios de borde (alta y cobros con Wompi, webhooks, notificaciones, TRA, archivos) corren en
Cloudflare Workers, cerca del usuario y de los proveedores, y hablan con la API del núcleo en Render. Hace
falta una base común para crearlos sin repetir seguridad ni estructura, y un canal en el que el núcleo
sepa que una petición viene de un Worker nuestro y no de cualquiera en Internet.

## Alternativas

**Cómo se autentica el borde ante el núcleo**

|       | Opción                                                                                                | A favor                                                                                                        | En contra                                                                                       |
| ----- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **A** | **HMAC-SHA256 con secreto compartido sobre método, ruta y cuerpo crudo, con marca de tiempo y nonce** | **Sin dependencias; Web Crypto igual en Node y Workers; verifica integridad del cuerpo; rechaza repeticiones** | **Un secreto que rotar; nonces que recordar**                                                   |
| B     | Cloudflare Queues como canal                                                                          | Desacopla y reintenta                                                                                          | La API vive en Render: necesita un consumidor HTTP igual, y otro proveedor en el camino crítico |
| C     | mTLS (Cloudflare → Render)                                                                            | Fuerte                                                                                                         | Render no ofrece mTLS de cliente en el plan actual                                              |
| D     | JWT firmado por el Worker                                                                             | Estándar                                                                                                       | No firma el cuerpo; más superficie (algoritmos, `alg: none`)                                    |
| E     | Lista de IPs de Cloudflare                                                                            | Simple                                                                                                         | Cualquier Worker de cualquier cuenta sale por esas IPs                                          |

**Dónde vive el código común**

|       | Opción                                                                                            | A favor                                                                              | En contra                                                |
| ----- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| **1** | **`paquetes/firma-borde` (formato y verificación, sin plataforma) + `workers/compartido` (Hono)** | **Núcleo y Workers firman y verifican con el mismo código; el núcleo no carga Hono** | **Dos paquetes**                                         |
| 2     | Todo en `workers/compartido`                                                                      | Uno solo                                                                             | El backend tendría que importar Hono o duplicar la firma |

**Qué llave usa cada Worker**

|        | Opción                                                                                                     | A favor                                                                                                        | En contra                                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| I      | Un secreto único compartido por todos                                                                      | Simple                                                                                                         | Si cae un Worker (p. ej. notificaciones) puede firmar como el de cobros; el núcleo no sabe quién llama |
| **II** | **Llave propia por Worker derivada de un maestro que solo tiene el núcleo, con emisor y destino firmados** | **Un Worker caído solo firma como sí mismo; cada ruta dice qué Workers acepta; sin secretos que crear a mano** | **El nombre del servicio es parte del contrato**                                                       |

## Decisión

A, 1 y II.

**Formato.** Cabecera `x-gesthor-firma: k=<emisor>,t=<segundos>,n=<nonce>,v1=<hex>`. `v1` es HMAC-SHA256 del
texto `v1⏎emisor⏎destino⏎t⏎nonce⏎MÉTODO⏎ruta?query⏎sha256(cuerpo crudo)`; ningún campo admite saltos de
línea, así que dos peticiones distintas nunca dan el mismo texto, y emisor y destino atan la firma a una
dirección. Las rutas con `//`, `\`, `.`, `..` o `#` se rechazan: `new URL` o un proxy las reescribirían. Se
verifica con `crypto.subtle.verify` (tiempo constante), dentro de ±5 minutos, y el par emisor-nonce se
registra para rechazar la repetición. Al cliente solo se le responde 401; el motivo queda en el registro.

**Llaves.** El núcleo guarda el maestro (`SECRETO_BORDE`, 32 bytes o más; `SECRETO_BORDE_ANTERIOR` durante
una rotación). La llave de un Worker es `HMAC-SHA256(maestro, "gesthor-borde-v1:<servicio>")`
(`derivarLlaveDeServicio`) y es lo único que el Worker recibe. El nombre del servicio es el de su carpeta en
`workers/` y la constante `SERVICIO` de su `composicion.ts`.

**Núcleo.** Una ruta para el borde lleva `@SoloBorde('<servicio>', ...)`: exige la firma con `FirmaBordeGuard`
(sin emisores declarados o sin maestro rechaza todo) y la saca del contrato público. La API guarda el cuerpo
crudo (`rawBody`) para verificar POST. Los nonces viven en memoria (`BordeModule`) porque la API corre en
una instancia; al escalar, o para cubrir el reinicio, se cambia por Redis (`SET NX EX`) detrás del puerto.

**Datos de negocio.** Una ruta del borde que lea o escriba datos de una empresa recibe `empresa_id` (y
`sede_id`) dentro del cuerpo firmado, el núcleo valida que existe y abre la transacción con
`ejecutarEnEmpresa`, igual que una petición de usuario, con su prueba de aislamiento. Nunca con
`gesthor_worker`.

**Workers.** Cada uno en `workers/<servicio>/` con `dominio/`, `aplicacion/`, `infraestructura/`,
`presentacion/`, `composicion.ts` e `index.ts`. Las reglas están en `workers/compartido/dependency-cruiser.cjs`,
se prueban con fixtures en `workers/compartido/test/arquitectura/` y el CI las corre en cada carpeta que
tenga `wrangler.jsonc`. `@gesthor/borde` da la app Hono base (cabeceras estrictas, id de petición, límite de
cuerpo, errores JSON sin detalles) y el cliente firmado, que firma la URL ya normalizada, nunca sale del
origen del núcleo, no sigue redirecciones y corta a los 5 s (o a lo que diga el Worker). Hono es dependencia par para que haya una sola
copia. Los Workers no usan `nodejs_compat`. El sentido núcleo → Worker se agregará con su primer uso y con
un registro de nonces en Durable Objects: la memoria de un isolate no impide repeticiones.

El Worker de ejemplo, `salud-borde`, expone `/salud` sin tocar el núcleo y cada 10 minutos comprueba con una
petición firmada `GET /api/v1/salud/borde`; si falla, lo registra como error para que Workers Observability
alerte.

**Despliegue.** El CI corre lint, capas, tipos, pruebas y un bundle sin publicar. La primera vez, el flujo
Despliegue crea el maestro en Render. Después de la API, un paso deriva la llave de cada
`workers/<servicio>/` a un archivo 600 en el directorio temporal del runner, y otro paso, que no tiene la
llave de Render ni el maestro, publica cada Worker con `--config wrangler.jsonc`, `NUCLEO_URL = API_URL` y
`SECRETO_NUCLEO` en el mismo despliegue (`--secrets-file`). Antes valida el `wrangler.jsonc` con una lista
de claves permitidas (sin `build`) y que no haya otra configuración que wrangler leería primero. `nucleo`
es un nombre reservado.
Nadie tiene que generar ni copiar secretos a mano.

## Consecuencias

- El job de Workers lee el maestro con `RENDER_API_KEY`; la llave de Render ya da control total del
  servicio, así que no amplía lo que un atacante con ella podría hacer.
- Rotar: en Render copiar el actual a `SECRETO_BORDE_ANTERIOR`, poner uno nuevo en `SECRETO_BORDE` y
  desplegar; los Workers reciben su llave nueva y mientras tanto la vieja sigue valiendo. Después borrar el
  anterior.
- Renombrar la carpeta de un Worker cambia su llave y su identidad: hay que actualizar sus `@SoloBorde`.
- Los webhooks de terceros (Wompi, CONTA) no usan esta firma: verifican la del proveedor en su Worker.
- El cliente firmado pide `redirect: 'manual'`: workerd rechaza `'error'` y hasta #76 ninguna petición del borde salía.
  Las pruebas en Node no lo veían; un Worker nuevo se prueba también con `wrangler dev`.
- Un Worker nuevo copia la estructura de `salud-borde` y hereda reglas, CI y despliegue sin tocar flujos.
