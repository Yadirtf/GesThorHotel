# ADR-0002: Pila y despliegue

- Estado: aceptada (2026-12-06, Inge)

## Decisión

| Pieza         | Elección                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repositorio   | Monorepo con pnpm workspaces: `backend/`, `frontend/` y más adelante `workers/`                                                                        |
| Backend       | NestJS 12 + TypeScript 6.0 en Render (servicio web, región Virginia)                                                                                   |
| Base de datos | PostgreSQL en Neon (capa gratuita en desarrollo)                                                                                                       |
| Frontend      | React 19 + Vite + TanStack Router y Query + Tailwind 4 en Cloudflare Pages                                                                             |
| CI/CD         | GitHub Actions: CI en cada PR; al fusionar a `main` y con CI verde se aplican migraciones, se redespliega Render por deploy hook y se publica en Pages |

TypeScript se queda en 6.0 porque typescript-eslint aún no soporta TypeScript 7.

## Consecuencias

- El plan gratuito de Render se duerme tras inactividad y el de Neon suspende el cómputo: hay arranque en
  frío. Antes de los hoteles piloto conviene el plan pago más pequeño de Render.
- La API usa la URL de Neon con pooler; las migraciones usan la URL directa.
- El auto despliegue de Render queda apagado: el despliegue lo controla GitHub Actions después del CI.
