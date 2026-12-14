# Workers de borde

Microservicios en Cloudflare Workers con Hono: alta y cobros, webhooks, notificaciones, TRA y archivos.
Hablan con la API del núcleo con peticiones firmadas ([ADR-0010](../Docs/decisiones/0010-workers-de-borde-y-firma.md)).

| Carpeta        | Qué es                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `compartido/`  | `@gesthor/borde`: app Hono base, cliente firmado hacia el núcleo, `exigirFirma`, registro JSON y las reglas de capas (`dependency-cruiser.cjs`) |
| `salud-borde/` | Worker de ejemplo: `GET /salud` y un cron que comprueba cada 10 minutos que el núcleo acepta su firma                                           |

## Crear un Worker nuevo

1. Copia `salud-borde/` a `workers/<nombre>/` y cambia `name` en `package.json` y `wrangler.jsonc`.
2. Respeta las capas: `dominio/` puro, `aplicacion/` con casos de uso y puertos, `infraestructura/` con
   adaptadores (Hono, fetch, Cloudflare), `presentacion/` con rutas, `composicion.ts` arma todo e `index.ts`
   exporta el Worker. `pnpm lint` lo verifica.
3. El CI y el despliegue lo toman solos (`workers/*`). Si necesita otros secretos, agrégalos al flujo
   Despliegue en `.github/scripts/publicar-workers.sh`.

## Correr en local

```bash
pnpm --filter @gesthor/worker-salud-borde dev     # wrangler dev en http://localhost:8787
curl http://localhost:8787/salud
```

Para probar la firma contra la API local, crea `workers/salud-borde/.dev.vars` (ignorado por git) con
`NUCLEO_URL=http://localhost:3000` y `SECRETO_NUCLEO=<el mismo SECRETO_BORDE de backend/.env>`, y dispara el
cron con `curl "http://localhost:8787/__scheduled"` (wrangler dev `--test-scheduled`).
