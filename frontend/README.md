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

| Script             | Qué hace                                                                            |
| ------------------ | ----------------------------------------------------------------------------------- |
| `dev`              | Servidor de desarrollo de Vite.                                                     |
| `build`            | Regenera el cliente del contrato, verifica tipos y genera `dist/` (sin sourcemaps). |
| `contrato:generar` | Tipos del cliente desde `backend/openapi.json` (`contrato-api.gen.ts`, ADR-0008).   |
| `preview`          | Sirve el `dist/` generado.                                                          |
| `lint`             | ESLint sin advertencias permitidas (incluye reglas de capas).                       |
| `typecheck`        | `tsc --noEmit`.                                                                     |
| `test`             | Vitest con cobertura (mínimo 80 % de líneas y ramas sobre `src`).                   |
| `test:watch`       | Vitest en modo observación.                                                         |

Todo lo `VITE_*` queda incrustado en el JavaScript público: **nunca** pongas secretos ahí.

## Capas

```
src/
  main.tsx              solo monta <App/>
  app/
    composicion/        descubre las funcionalidades (import.meta.glob) y anida sus proveedores
    hoteles/            página de presentación (/hoteles): HTML hecho al compilar, sin JavaScript en el navegador (plugins/pagina-estatica.ts)
    menu/               arma el menú y los atajos con lo que declara cada composicion.ts (#68)
    rutas/              una ruta por archivo (TanStack Router por archivos); __root.tsx es la disposición
    enrutador/          enrutador y arbol-rutas.gen.ts (generado: no se edita ni se revisa con lint)
    dependencias.ts     lee el entorno, crea el cliente HTTP y compone las funcionalidades
  compartido/
    composicion/        contrato DescriptorFuncionalidad y definirFuncionalidad()
    dominio/            hoy vacía: tipos puros propios del frontend (Dinero y Resultado vienen de @gesthor/dominio)
    infraestructura/    cliente HTTP (fetch + timeout), lectura del entorno con zod
    ui/                 componentes base accesibles, uno por archivo
  funcionalidades/<nombre>/
    dominio/            tipos y reglas puras
    aplicacion/         puertos (interfaces) y casos de uso
    infraestructura/    adaptadores que implementan los puertos (HTTP + zod)
    presentacion/       hooks de TanStack Query, contexto de inyección y componentes
    index.ts            API pública: tipos de dominio y componentes
    composicion.ts      exporta `funcionalidad = definirFuncionalidad({ nombre, fabrica, Proveedor })`
```

## Sistema de diseño

- `src/app/estilos/paleta.css`: colores crudos de la marca (verde selva, terracota, arena).
- `src/app/estilos/tema.css`: tokens semánticos (`bg-superficie`, `text-texto`, `bg-primario`,
  `text-peligro-texto`...). Los componentes usan solo estos, así funcionan en claro y en oscuro
  (`<html data-tema="oscuro">`). `contraste.test.ts` lee este archivo y exige 4,5:1 en texto y 3:1
  en bordes de control y foco, en los dos temas.
- `src/app/estilos/densidad.css`: densidad estándar y guiada (`<html data-densidad="guiada">`).
- `src/app/estilos/forma.css`: tipografía (Inter y Fraunces, servidas desde el propio dominio), escala
  de textos, radios, sombras y movimiento.
- `src/compartido/ui/`: `Boton`, `Campo`, `Dialogo` (sobre `<dialog>` nativo: foco atrapado, Escape
  e inercia los da el navegador, sin estilos en línea que rompan la CSP), `Tabla`, `Aviso`,
  `InsigniaEstado`, `Tarjeta`, `Icono` y los patrones de pantalla y formulario (`Pagina`,
  `DisposicionAcceso`, `EncabezadoPagina`, `SeccionFormulario`, `BarraAcciones`, `ProgresoFormulario`,
  `EstadoVacio`, `Esqueleto`). `accesibilidad.test.tsx` los pasa por axe-core.
- Cómo y cuándo usar cada uno: [Docs/diseno](../Docs/diseno/README.md).
- El tema arranca con el del sistema operativo y se cambia con «Modo oscuro»; no se guarda en el
  navegador (la preferencia por usuario llegará con la sesión).

## Reglas de dependencia

Las impone `eslint-plugin-boundaries` en `eslint/capas.js` (y `eslint-plugin-import-x` prohíbe ciclos en `eslint/ciclos.js`); romperlas hace fallar `lint`. `test/arquitectura/` demuestra con fixtures que cada regla sigue fallando.

- `dominio`: solo dominio compartido (`compartido/dominio` y `@gesthor/dominio`) y `@gesthor/catalogo` (precios y módulos, ADR-0011; también en `aplicacion` y `presentacion`). Sin React, TanStack, HTTP ni zod.
- `aplicacion`: solo `dominio` propio y dominio compartido.
- `infraestructura`: `aplicacion` y `dominio` propios, `compartido/dominio`, `@gesthor/dominio`,
  `compartido/infraestructura`, `zod`, `fflate` y `@zxing/library`. Nunca `presentacion`.
- `presentacion`: `aplicacion` y `dominio` propios, `compartido/dominio`, `compartido/ui`,
  React, TanStack Query y el `index.ts` de otras funcionalidades. Nunca `infraestructura`:
  recibe los casos de uso inyectados desde `app/` por contexto React.
- Entre funcionalidades solo se usa el `index.ts`, nunca archivos internos.
- `compartido/composicion`: solo dominio, infraestructura y nombres de iconos compartidos, y React; nunca una
  funcionalidad.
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
6. Expón en `index.ts` solo tipos y componentes públicos.
7. En `composicion.ts` exporta `funcionalidad = definirFuncionalidad({ nombre, fabrica, Proveedor, menu })`
   (`menu` solo si tiene una pantalla en el menú):
   `nombre` es el de la carpeta, `fabrica` recibe `{ clienteHttp }` y construye los casos de uso,
   y `Proveedor` los recibe en `dependencias`. `app/` la descubre sola: no se edita nada en `app/`.
8. Si tiene página, crea un archivo en `app/rutas/` (por ejemplo `reservas.tsx` para `/reservas`,
   con `export const Route = createFileRoute('/reservas')({ component })`). El árbol
   `arbol-rutas.gen.ts` se regenera solo con `dev`, `build` o `test`; súbelo junto con la ruta
   (el CI falla si quedó desactualizado). Cada ruta se carga en su propio fragmento (code splitting).
   Todo archivo de `app/rutas/` es una ruta: los auxiliares van con prefijo `-` (el generador los ignora)
   o en `app/componentes/`. Las páginas solo usan el `index.ts` de las funcionalidades, nunca su
   `composicion.ts` (regla `app-rutas`). `Route`, `__root.tsx`, `index.tsx` y `routeTree` quedan en
   inglés porque los exige TanStack Router.

## Despliegue (Cloudflare Workers con archivos estáticos)

- `wrangler.jsonc`: nombre del Worker y fallback de SPA (`not_found_handling: single-page-application`).
- `public/_headers`: CSP estricta y demás cabeceras de seguridad. **Por ambiente** hay que
  reemplazar el marcador `https://api.gesthor.invalid` de `connect-src` por el dominio real
  de la API (el mismo de `VITE_API_URL`).
