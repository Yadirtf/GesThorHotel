# ADR-0010: Workers de borde con Hono y firma HMAC con el núcleo

- Estado: propuesta (2026-12-14, historia #57). Queda aceptada al fusionar su PR.

## Contexto

Los microservicios de borde (alta y cobros con Wompi, webhooks, notificaciones, TRA, archivos) corren en
Cloudflare Workers, cerca del usuario y de los proveedores, y hablan con la API del núcleo en Render. Hace
falta una base común para crearlos sin repetir seguridad ni estructura, y un canal en el que el núcleo
sepa que una petición viene de un Worker nuestro y no de cualquiera en Internet.

## Alternativas

**Cómo se autentica el borde ante el núcleo**

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| **A** | **HMAC-SHA256 con secreto compartido sobre método, ruta y cuerpo crudo, con marca de tiempo y nonce** | **Sin dependencias; Web Crypto igual en Node y Workers; verifica integridad del cuerpo; rechaza repeticiones** | **Un secreto que rotar; nonces que recordar** |
| B | Cloudflare Queues como canal | Desacopla y reintenta | La API vive en Render: necesita un consumidor HTTP igual, y otro proveedor en el camino crítico |
| C | mTLS (Cloudflare → Render) | Fuerte | Render no ofrece mTLS de cliente en el plan actual |
| D | JWT firmado por el Worker | Estándar | No firma el cuerpo; más superficie (algoritmos, `alg: none`) |
| E | Lista de IPs de Cloudflare | Simple | Cualquier Worker de cualquier cuenta sale por esas IPs |

**Dónde vive el código común**

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| **1** | **`paquetes/firma-borde` (formato y verificación, sin plataforma) + `workers/compartido` (Hono)** | **Núcleo y Workers firman y verifican con el mismo código; el núcleo no carga Hono** | **Dos paquetes** |
| 2 | Todo en `workers/compartido` | Uno solo | El backend tendría que importar Hono o duplicar la firma |

## Decisión

A y 1.

**Formato.** Cabecera `x-gesthor-firma: t=<segundos>,n=<nonce>,v1=<hex>`. `v1` es HMAC-SHA256 del texto
`v1⏎t⏎nonce⏎MÉTODO⏎ruta?query⏎sha256(cuerpo crudo)`; ningún campo admite saltos de línea, así que dos
peticiones distintas nunca dan el mismo texto. Se verifica con `crypto.subtle.verify` (tiempo constante),
dentro de ±5 minutos, y el nonce se registra para rechazar la repetición. Secretos de al menos 32 bytes;
durante una rotación se aceptan el vigente y el anterior (`SECRETO_BORDE`, `SECRETO_BORDE_ANTERIOR`).
Al cliente solo se le responde 401; el motivo queda en el registro. Sin secreto configurado se rechaza todo.

**Núcleo.** `FirmaBordeGuard` (`compartido/presentacion/seguridad/`) protege las rutas para el borde con
`@UseGuards`. La API guarda el cuerpo crudo (`rawBody`) para verificar POST. Los nonces viven en memoria
(`BordeModule`) porque la API corre en una instancia; al escalar se cambia por Redis detrás del mismo puerto.
Las rutas del borde quedan fuera del contrato público (`@ApiExcludeEndpoint`).

**Workers.** Cada uno en `workers/<nombre>/` con `dominio/`, `aplicacion/`, `infraestructura/`,
`presentacion/`, `composicion.ts` e `index.ts`; las reglas están en `workers/compartido/dependency-cruiser.cjs`
y se prueban con fixtures. `@gesthor/borde` da la app Hono base (cabeceras estrictas, id de petición, límite
de cuerpo, errores JSON sin detalles), el cliente firmado (sin redirecciones, 5 s) y `exigirFirma` para el
sentido núcleo → Worker. Los Workers no usan `nodejs_compat`. El de ejemplo, `salud-borde`, expone `/salud`
sin tocar el núcleo y cada 10 minutos comprueba con una petición firmada `GET /api/v1/salud/borde`; si falla,
lo registra como error para que Workers Observability alerte.

**Despliegue.** El CI corre lint, capas, tipos, pruebas y un bundle sin publicar. Render es la fuente de
verdad del secreto: la primera vez, el flujo Despliegue crea `SECRETO_BORDE` en la API con 32 bytes
aleatorios. Después de la API, publica cada `workers/*/wrangler.jsonc` con `NUCLEO_URL = API_URL` y le
copia ese valor como `SECRETO_NUCLEO` por stdin. Nadie tiene que generar ni copiar secretos a mano.

## Consecuencias

- El job de Workers necesita `RENDER_API_KEY` para leer el secreto: la llave de Render ya da control
  total del servicio, así que no amplía lo que un atacante con ella podría hacer.
- Rotar: en Render copiar el actual a `SECRETO_BORDE_ANTERIOR`, poner uno nuevo en `SECRETO_BORDE`,
  desplegar y luego borrar el anterior.
- Los webhooks de terceros (Wompi, CONTA) no usan esta firma: verifican la del proveedor en su Worker.
- Un Worker nuevo copia la estructura de `salud-borde` y hereda reglas, CI y despliegue sin tocar flujos.
