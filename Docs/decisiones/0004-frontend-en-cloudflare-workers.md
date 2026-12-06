# ADR-0004: Frontend como Worker de archivos estáticos en Cloudflare

- Estado: aceptada (2026-12-06, Inge). Reemplaza la fila «Frontend» de ADR-0002 en lo que toca al alojamiento.

## Contexto

Inge configuró el frontend en `https://gesthor.creathor.workers.dev`, un dominio de Workers y no de Pages.
Cloudflare recomienda hoy Workers con archivos estáticos para sitios nuevos.

## Decisión

El frontend se publica como el Worker `gesthor` con `assets` (sin código de servidor), definido en
`frontend/wrangler.jsonc`. El flujo `Despliegue` ejecuta `wrangler deploy` desde `frontend/`.

## Consecuencias

- El fallback de la SPA lo da `not_found_handling: single-page-application`; ya no hay `_redirects`.
- `_headers` sigue aplicando la CSP y demás cabeceras; el flujo reemplaza el marcador por el dominio de `API_URL`.
- El token de Cloudflare necesita Workers Scripts: Edit. La variable `CLOUDFLARE_PAGES_PROYECTO` ya no se usa.
- Más adelante, los microservicios de borde (Hono) vivirán en el mismo tipo de plataforma.
