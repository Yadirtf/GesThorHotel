# Arquitectura limpia de GesThorHotel

Este documento vuelve reglas concretas lo que fija el [documento de diseño](https://claude.ai/artifact/XHP5KDRhkfhs4EHnNLpMxy).
Cualquier persona o agente lo sigue. Cambiar una regla exige un ADR en `Docs/decisiones/`.

## 1. Piezas y dónde corren

| Pieza | Carpeta | Tecnología | Dónde |
| --- | --- | --- | --- |
| API del núcleo PMS | `backend/` | NestJS 12, TypeScript, Drizzle ORM | Render (servicio web) |
| Dominio compartido | `paquetes/dominio/` | TypeScript sin dependencias (`@gesthor/dominio`) | Lo importan backend, frontend y Workers ([ADR-0007](../decisiones/0007-paquete-de-dominio-compartido.md)) |
| Catálogo de módulos | `paquetes/catalogo/` | TypeScript; solo depende de `@gesthor/dominio` (`@gesthor/catalogo`) | Módulos, dependencias y cotización para landing, consola, API y Workers ([ADR-0011](../decisiones/0011-catalogo-de-modulos-y-derechos.md)); los planes y precios están en la base ([ADR-0020](../decisiones/0020-planes-y-precios-desde-la-consola.md)). Cada capa de dominio lo habilita en sus reglas, con fixture, en su primer uso (#64 backend, #77 frontend, el Worker de cobro en #75) |
| Base de datos | `backend/migraciones/` | PostgreSQL | Neon |
| Aplicación del hotel | `frontend/` | React 19, Vite, TanStack Router y Query, Tailwind 4 | Cloudflare Workers (archivos estáticos) |
| Microservicios de borde | `workers/` | Hono en Cloudflare Workers, firma HMAC con el núcleo ([ADR-0010](../decisiones/0010-workers-de-borde-y-firma.md)) | Cloudflare |
| Facturación electrónica | otro repositorio (CONTA) | API REST + webhooks | Servicio externo |

Monorepo con pnpm workspaces. Cada carpeta tiene su propio flujo reutilizable de CI (`ci-paquetes.yml`, `ci-backend.yml`, `ci-frontend.yml`, `ci-workers.yml`) y `ci.yml` los corre en cada PR.

## 2. Las cuatro capas

| Capa | Contiene | Puede depender de | Nunca depende de |
| --- | --- | --- | --- |
| Dominio | Entidades, objetos de valor (`Dinero`, `RangoFechas`), eventos, reglas | Solo `@gesthor/dominio` y `@gesthor/catalogo` | Frameworks, ORM, HTTP, otras capas |
| Aplicación | Casos de uso (clases puras), puertos (interfaces + `Symbol`) | Dominio | Infraestructura, presentación, NestJS, React |
| Infraestructura | Repositorios Drizzle, adaptadores (CONTA, Wompi, MinCIT), HTTP del frontend | Aplicación y dominio | Presentación |
| Presentación | Controladores NestJS, componentes y hooks de React | Aplicación y dominio | Infraestructura (la recibe inyectada) |

La composición (qué adaptador implementa qué puerto) vive solo en `*.module.ts` en el backend, o en
`infraestructura/proveedores-*.ts`, que solo exportan `Provider[]` y solo los importa el `*.module.ts` del módulo. En el
frontend vive en el `composicion.ts` de cada funcionalidad, y `frontend/src/app/` solo aporta los servicios
transversales, los descubre y anida sus proveedores ([ADR-0006](../decisiones/0006-composicion-del-frontend.md)).

```
   presentacion  ──►  aplicacion  ──►  dominio
        │                 ▲               ▲
        └──(inyección)──  infraestructura ┘
```

## 3. Reglas verificadas en CI

| Regla | Backend | Frontend |
| --- | --- | --- |
| Dominio puro | dependency-cruiser `dominio-puro` | boundaries |
| Aplicación sin detalles | `aplicacion-sin-detalles` | boundaries |
| Presentación sin infraestructura | `presentacion-sin-infraestructura` | boundaries |
| Módulos y funcionalidades solo por `index.ts` | `modulos-solo-por-api-publica` | boundaries (`fileInternalPath: index.ts`) |
| Sin ciclos | `sin-ciclos` | `import-x/no-cycle` |
| Producción no importa pruebas ni fixtures | `src-no-importa-test` | `no-restricted-imports` |
| Solo capas conocidas dentro de un módulo | `solo-capas-conocidas-en-modulos` | `boundaries/no-unknown-files` |
| ORM y driver solo en infraestructura | `orm-solo-en-infraestructura` | — |
| `index.ts` no expone infraestructura | `index-sin-detalles` | `composicion.ts` separado, solo para `app/` |
| Archivos ≤ 200 líneas, funciones ≤ 60 | ESLint `max-lines` | ESLint |
| Los derechos por módulo solo los cambia `suscripciones` | `derechos-sin-otros-caminos` | — |
| El contexto se arma con `contextoDe` | `contexto-solo-por-fabrica` | — |
| Compartir una transacción entre módulos se autoriza por par | `transaccion-compartida-solo-con-adr` | — |
| Dinero sin `number` ni `parseFloat` | ESLint `no-restricted-syntax` | `Dinero` en bigint |

Las reglas también se prueban: `test/arquitectura/` de cada paquete corre dependency-cruiser y ESLint
con la configuración real sobre fixtures que las violan a propósito, y espera el error con el nombre
de cada regla. Si alguien borra, apaga o baja a aviso una regla, `pnpm test` falla; los fixtures no se pueden
silenciar con `eslint-disable`. En el backend, una
regla nueva de dependency-cruiser sin fixture también hace fallar la prueba.

## 4. Estructura

Ver `backend/README.md` y `frontend/README.md`. En resumen:

```
paquetes/dominio/src/        # Dinero, Porcentaje, redondeo, reparto, Nit, Resultado, ErrorDominio, DIVIPOLA
backend/src/
  compartido/{dominio,aplicacion,infraestructura,presentacion}/
  modulos/<modulo>/{dominio,aplicacion,infraestructura,presentacion}/ + <modulo>.module.ts + index.ts
frontend/src/
  app/                      # descubre funcionalidades, rutas/ (una por archivo), proveedores, estilos,
                            # componentes/ y preferencias/ (presentación propia: sin infraestructura)
  compartido/{dominio,infraestructura,ui,composicion}/
  funcionalidades/<funcionalidad>/{dominio,aplicacion,infraestructura,presentacion}/ + index.ts
paquetes/firma-borde/src/    # firma HMAC entre borde y núcleo (Web Crypto)
paquetes/catalogo/src/       # módulos, dependencias, leerOferta y cotizarPlan; datos/ con las versiones publicadas
workers/compartido/src/      # @gesthor/borde: app Hono base, cliente firmado y reglas de capas
workers/<worker>/src/{dominio,aplicacion,infraestructura,presentacion}/ + composicion.ts + index.ts
```

## 5. Patrones obligatorios

| Situación | Patrón |
| --- | --- |
| Caso de uso que cambia estado | Comando → valida → carga agregado → regla de dominio → guarda en una transacción → eventos al outbox |
| Comunicación entre módulos | Eventos de dominio por outbox transaccional (`registrarEventos` con la `tx` de `ejecutarEnEmpresa`) y manejadores idempotentes por id de evento ([ADR-0009](../decisiones/0009-outbox-y-colas.md)); nunca el repositorio de otro módulo. Excepciones: las dos filas siguientes |
| Consulta de solo lectura a otro módulo | Puerto en el `index.ts` del dueño, que lee sus tablas en su propia transacción, conectado en el `*.module.ts` ([ADR-0015](../decisiones/0015-datos-personales-del-huesped.md)). Si la regla exige atomicidad, la fila siguiente |
| Regla atómica entre dos módulos | Puerto en el `index.ts` del dueño que recibe `TransaccionAbierta`; solo lo llama la infraestructura y cada par se autoriza en dependency-cruiser ([ADR-0014](../decisiones/0014-transaccion-compartida-entre-modulos.md)) |
| Multi-empresa | `ContextoEmpresa` en cada caso de uso; la infraestructura fija `app.empresa_id` y `app.sede_id` con `set_config` por transacción para RLS |
| Sobreventa | Tabla `estadias`: restricción de exclusión con `daterange` y `btree_gist` por habitación, y un turno por sede para elegir la habitación |
| Módulo opcional | Cada permiso declara su módulo (`MODULO_DE_PERMISO`) y la guarda exige que esté encendido en la sede; colas, crons y rutas `@SoloBorde` consultan `ConsultarDerechos` antes de escribir ([ADR-0011](../decisiones/0011-catalogo-de-modulos-y-derechos.md)) |
| Fecha hotelera | El primer día sin cerrar: solo avanza cuando alguien cierra el día, y vender, recibir o limpiar no la esperan ([ADR-0042](../decisiones/0042-cierre-del-dia.md)); cada sede guarda su zona horaria (hoy solo America/Bogota, fijada por CHECK en la migración 0014) |
| Folio | Inmutable: un cargo se anula con un cargo inverso auditado |
| Integraciones externas | En cola, idempotentes por llave, con reintentos y registro de intentos |
| Errores esperables | `Resultado<T, E>`; las excepciones son para fallas técnicas |
| Errores HTTP | `FiltroErrores`: JSON uniforme, sin trazas ni SQL hacia el cliente |
| Borde ↔ núcleo | Petición firmada con la llave propia del Worker (`@gesthor/firma-borde`); el núcleo la exige con `@SoloBorde(...)` ([ADR-0010](../decisiones/0010-workers-de-borde-y-firma.md)) |
| Contrato HTTP | Esquema zod en `presentacion/` con `standardSchema` → `backend/openapi.json` → cliente tipado del frontend ([ADR-0008](../decisiones/0008-contrato-openapi.md)) |

## 6. Pruebas por capa

| Capa | Tipo | Regla |
| --- | --- | --- |
| Dominio | Unitarias | Sin mocks de frameworks; cada regla de negocio |
| Aplicación | Unitarias con dobles de los puertos | Caso feliz y errores esperables |
| Infraestructura | Integración contra PostgreSQL real | Incluye prueba de aislamiento entre empresas |
| Presentación | E2E (supertest) y Testing Library | Autorización por rol y sede |

Cobertura mínima de 80 % en líneas y ramas, verificada en CI.
