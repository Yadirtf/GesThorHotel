# GesThorHotel

PMS hotelero SaaS para Colombia: varias empresas y sedes, módulos que cada hotel enciende, cumplimiento
colombiano (TRA, exención de IVA a no residentes) y facturación electrónica vía CONTA.

| Carpeta                                                   | Qué es                                                               | Despliegue                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------ |
| [`backend/`](backend/README.md)                           | API NestJS, monolito modular con arquitectura limpia, Drizzle + Neon | Render                                           |
| [`frontend/`](frontend/README.md)                         | App React + Vite, arquitectura limpia por funcionalidades            | Cloudflare Workers (archivos estáticos)          |
| [`paquetes/dominio/`](paquetes/dominio/README.md)         | Dominio compartido sin dependencias: Dinero, Porcentaje, Resultado   | Lo usan backend y frontend                       |
| [`paquetes/firma-borde/`](paquetes/firma-borde/README.md) | Firma HMAC entre los Workers de borde y la API                       | La usan backend y workers                        |
| [`paquetes/catalogo/`](paquetes/catalogo/README.md)       | Catálogo de módulos, dependencias y cotización con IVA               | Lo usan y usarán landing, consola, API y workers |
| [`workers/`](workers/README.md)                           | Microservicios de borde con Hono (ADR-0010)                          | Cloudflare Workers                               |
| [`Docs/`](Docs/arquitectura/arquitectura-limpia.md)       | Arquitectura, ADR y forma de trabajo                                 | —                                                |

## Empezar

```bash
corepack enable          # activa pnpm (versión fijada en package.json)
pnpm install
pnpm verificar           # lint, reglas de arquitectura, tipos, pruebas y build de todo
```

## Automatización

| Flujo      | Cuándo                              | Qué hace                                                                                  |
| ---------- | ----------------------------------- | ----------------------------------------------------------------------------------------- |
| CI         | Cada PR y push a `main`             | Lint, capas, tipos, pruebas con cobertura y build de paquetes, backend y frontend         |
| Seguridad  | Cada PR, push a `main` y cada lunes | CodeQL, gitleaks, `pnpm audit`, revisión de dependencias nuevas                           |
| Despliegue | Al fusionar a `main` con CI verde   | Migraciones en Neon → API en Render → frontend en Cloudflare Workers (archivos estáticos) |
| Limpieza   | Cada 6 horas                        | Borra artefactos y cachés de Actions con más de 24 h                                      |

El backlog se lleva con Scrum en [Issues](https://github.com/Yadirtf/GesThorHotel/issues): ver
[Docs/forma-de-trabajo/scrum.md](Docs/forma-de-trabajo/scrum.md).
