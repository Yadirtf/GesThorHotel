# Workers de borde

Microservicios en Cloudflare Workers con Hono: alta y cobros, webhooks, notificaciones, TRA y archivos.
Hablan con la API del núcleo con peticiones firmadas ([ADR-0010](../Docs/decisiones/0010-workers-de-borde-y-firma.md)).

| Carpeta          | Qué es                                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compartido/`    | `@gesthor/borde`: app Hono base, cliente firmado hacia el núcleo, registro JSON y las reglas de capas (`dependency-cruiser.cjs`, probadas con fixtures)        |
| `wompi-eventos/` | `POST /eventos`: comprueba y guarda los eventos de Wompi y avisa al núcleo hasta que conteste ([ADR-0021](../Docs/decisiones/0021-pago-del-plan-con-wompi.md)) |
| `salud-borde/`   | Worker de ejemplo: `GET /salud` y un cron que comprueba cada 10 minutos que el núcleo acepta su firma                                                          |

## Crear un Worker nuevo

1. Copia `salud-borde/` a `workers/<servicio>/` y cambia `name` en `package.json` y `wrangler.jsonc` y la
   constante `SERVICIO` de `composicion.ts`. El nombre de la carpeta es el del servicio: con él se deriva
   su llave y el núcleo lo reconoce (`@SoloBorde('<servicio>')` en cada ruta que pueda llamar).
2. Respeta las capas: `dominio/` puro, `aplicacion/` con casos de uso y puertos, `infraestructura/` con
   adaptadores (Hono, fetch, Cloudflare), `presentacion/` con rutas, `composicion.ts` arma todo e `index.ts`
   exporta el Worker. `pnpm lint` lo verifica.
3. El CI y el despliegue lo toman solos (`workers/*`), incluida su llave. Si necesita otros secretos,
   agrégalos en `.github/scripts/derivar-llaves-borde.sh`, solo para ese Worker.

## Correr en local

```bash
pnpm --filter @gesthor/worker-salud-borde dev     # wrangler dev en http://localhost:8787
curl http://localhost:8787/salud
```

Para probar la firma contra la API local, crea `workers/salud-borde/.dev.vars` (ignorado por git) con
`NUCLEO_URL=http://localhost:3000` y `SECRETO_NUCLEO=<llave derivada>`, donde la llave es
`printf 'gesthor-borde-v1:salud-borde' | openssl dgst -sha256 -hmac "<SECRETO_BORDE de backend/.env>"`, y dispara el
cron con `curl "http://localhost:8787/__scheduled"` (wrangler dev `--test-scheduled`).
