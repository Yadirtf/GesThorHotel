# Frontend de GesThorHotel

Aplicación web del PMS (React 19 + TypeScript + Vite), organizada con arquitectura
limpia por funcionalidades. Se despliega como Worker de archivos estáticos en Cloudflare (`https://gesthor.creathor.workers.dev`).

## Cómo correr

Desde la raíz del monorepo (Node 22, pnpm 10):

```bash
pnpm install
cp frontend/.env.example frontend/.env.local   # ajusta VITE_API_URL
pnpm --filter @gesthor/frontend dev             # http://localhost:5173
```

| Script       | Qué hace                                                          |
| ------------ | ----------------------------------------------------------------- |
| `dev`        | Servidor de desarrollo de Vite.                                   |
| `build`      | Verifica tipos y genera `dist/` (sin sourcemaps).                 |
| `preview`    | Sirve el `dist/` generado.                                        |
| `lint`       | ESLint sin advertencias permitidas (incluye reglas de capas).     |
| `typecheck`  | `tsc --noEmit`.                                                   |
| `test`       | Vitest con cobertura (mínimo 80 % de líneas y ramas sobre `src`). |
| `test:watch` | Vitest en modo observación.                                       |

Todo lo `VITE_*` queda incrustado en el JavaScript público: **nunca** pongas secretos ahí.

## Capas

```
src/
  main.tsx              solo monta <App/>
  app/                  composición: proveedores, enrutador, estilos, dependencias.ts
  compartido/
    dominio/            Resultado, Dinero (bigint en centavos), ErrorDominio
    infraestructura/    cliente HTTP (fetch + timeout), lectura del entorno con zod
    ui/                 componentes base accesibles, uno por archivo
  funcionalidades/<nombre>/
    dominio/            tipos y reglas puras
    aplicacion/         puertos (interfaces) y casos de uso
    infraestructura/    adaptadores que implementan los puertos (HTTP + zod)
    presentacion/       hooks de TanStack Query, contexto de inyección y componentes
    index.ts            API pública: tipos de dominio y componentes
    composicion.ts      fábricas de infraestructura y proveedor; solo lo importa app/
```

## Reglas de dependencia

Las impone `eslint-plugin-boundaries` en `eslint/capas.js` (y `eslint-plugin-import-x` prohíbe ciclos en `eslint/ciclos.js`); romperlas hace fallar `lint`. `test/arquitectura/` demuestra con fixtures que cada regla sigue fallando.

- `dominio`: solo dominio compartido. Sin React, TanStack, HTTP ni zod.
- `aplicacion`: solo `dominio` propio y dominio compartido.
- `infraestructura`: `aplicacion` y `dominio` propios, `compartido/dominio`,
  `compartido/infraestructura` y `zod`. Nunca `presentacion`.
- `presentacion`: `aplicacion` y `dominio` propios, `compartido/dominio`, `compartido/ui`,
  React, TanStack Query y el `index.ts` de otras funcionalidades. Nunca `infraestructura`:
  recibe los casos de uso inyectados desde `app/` por contexto React.
- Entre funcionalidades solo se usa el `index.ts`, nunca archivos internos.
- `app/` es la única capa que conoce todo; entra a cada funcionalidad por su `index.ts` o su `composicion.ts`.
- Archivos de máximo 200 líneas y funciones de máximo 60. Dinero nunca con `number`.
- Todo archivo de `src` debe pertenecer a una capa conocida.
- Además: prohibido `dangerouslySetInnerHTML`, `localStorage` y `sessionStorage`.

## Agregar una funcionalidad nueva

1. Crea `src/funcionalidades/<nombre>/` con `dominio/`, `aplicacion/puertos/`,
   `infraestructura/` y `presentacion/` (usa `estado-servicio` como modelo).
2. Dominio: tipos y reglas puras con sus pruebas. Dinero siempre con `Dinero`, nunca `number`.
3. Aplicación: define el puerto (interfaz) y el caso de uso `crear<CasoDeUso>(puerto)`,
   probado con un doble del puerto.
4. Infraestructura: implementa el puerto con `ClienteHttp` y valida la respuesta con zod;
   prueba con `fetch` simulado (válida, inválida, error de red y tiempo agotado).
5. Presentación: contexto `Proveedor<Nombre>` + hook de TanStack Query + componentes.
6. Expón en `index.ts` solo tipos y componentes públicos, y en `composicion.ts` lo que `app/` necesita para construirla.
7. En `app/dependencias.ts` crea los adaptadores y el caso de uso; añádelo a `Dependencias`
   y anida el proveedor en `app/proveedores/proveedor-dependencias.tsx`.
8. Si tiene página, crea su ruta en `app/enrutador/rutas/<ruta>.tsx` y regístrala en
   `app/enrutador/enrutador.tsx`.

## Despliegue (Cloudflare Workers con archivos estáticos)

- `wrangler.jsonc`: nombre del Worker y fallback de SPA (`not_found_handling: single-page-application`).
- `public/_headers`: CSP estricta y demás cabeceras de seguridad. **Por ambiente** hay que
  reemplazar el marcador `https://api.gesthor.invalid` de `connect-src` por el dominio real
  de la API (el mismo de `VITE_API_URL`).
