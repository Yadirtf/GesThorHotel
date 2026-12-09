# ADR-0008: Contrato OpenAPI desde esquemas zod y cliente tipado generado

- Estado: propuesta (2026-12-09, historia #56). Queda aceptada al fusionar su PR.

## Contexto

El frontend validaba las respuestas con esquemas zod escritos a mano, sin ningún vínculo con el backend:
si la API cambiaba un campo, el build pasaba y la pantalla fallaba en producción. Con 16 módulos en camino
hace falta que un cambio de contrato rompa el build.

## Alternativas

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| A | DTO con clases y decoradores `@ApiProperty` + class-validator | Lo clásico de NestJS | Tipos, validación y documentación por separado; dos dependencias más |
| **B** | **Esquemas zod en `presentacion/` + `@nestjs/swagger` 12, que lee Standard Schema** | **Un esquema da el tipo, la validación y el contrato; las rutas salen de los controladores (no hay registro aparte que se desalinee)** | **Depende de que zod siga implementando Standard JSON Schema** |
| C | nestjs-zod | Integración completa | No soporta NestJS 12 |
| D | Registro manual de rutas con zod-to-openapi | Sin NestJS en la generación | Rutas descritas dos veces: en el controlador y en el registro |
| **F1** | **openapi-typescript (solo tipos) + el `ClienteHttp` propio tipado por ruta** | **Cero código en tiempo de ejecución; se conserva el tiempo límite, `X-Request-Id` y `Resultado`** | **El cuerpo se sigue validando con zod en cada adaptador** |
| F2 | openapi-fetch / orval / hey-api | Cliente completo generado | Otra dependencia de ejecución; duplica lo que ya hace `ClienteHttp` |

## Decisión

B y F1.

- Cada respuesta se describe con un esquema zod en la `presentacion/` de su módulo, con `.meta({ id })`
  para que sea un componente con nombre, y se declara con `@ApiOkResponse({ standardSchema })` y afines.
  Los errores usan `esquemaErrorApi` (`ApiErroresComunes()`).
- `pnpm --filter @gesthor/backend build` corre `generar-openapi`: arma la app en modo *preview* (sin
  conectarse a nada) y escribe `backend/openapi.json`, que se sube al repositorio.
- La API **no publica** Swagger UI ni el JSON: no hay `/docs`. El contrato vive en el repositorio.
- `pnpm --filter @gesthor/frontend build` corre `contrato:generar` (openapi-typescript) y escribe
  `contrato-api.gen.ts`. `ClienteHttp.obtenerJson` solo acepta rutas GET del contrato (`RutaGet`) y cada
  adaptador ata su esquema zod a `RespuestaGet<ruta, estado>` con una prueba de tipos (`expectTypeOf`).
- `@nestjs/swagger` solo se importa en `presentacion/` y `arranque/` (regla `contrato-solo-en-presentacion`).

## Consecuencias

- CI falla si `openapi.json` no coincide con los controladores (prueba e2e y `git diff` en el job del
  backend) y si `contrato-api.gen.ts` no coincide con `openapi.json` (`git diff` en el job del frontend).
  Si se regenera, `tsc` marca cada adaptador cuyo esquema ya no coincide.
- Un e2e verifica que las respuestas reales (200, 503, 404) cumplen sus esquemas.
- Cambiar una respuesta es: editar el esquema zod, `pnpm build` en backend y frontend, ajustar lo que marque `tsc`.
- Las peticiones con cuerpo (POST, PUT) se validarán con el mismo esquema zod en un pipe cuando llegue la
  primera (#58); `RutaGet` se ampliará entonces a los demás métodos.
