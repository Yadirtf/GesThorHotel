# ADR-0008: Contrato OpenAPI desde esquemas zod y cliente tipado generado

- Estado: aceptada (2026-12-09, historia #56, PR #140).

## Contexto

El frontend validaba las respuestas con esquemas zod escritos a mano, sin ningún vínculo con el backend:
si la API cambiaba un campo, el build pasaba y la pantalla fallaba en producción. Con 16 módulos en camino
hace falta que un cambio de contrato rompa el build, también para rutas con parámetros y con cuerpo.

## Alternativas

|       | Opción                                                                              | A favor                                                                                            | En contra                                                                                          |
| ----- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A     | DTO con clases y decoradores `@ApiProperty` + class-validator                       | Lo clásico de NestJS                                                                               | Tipos, validación y documentación por separado; dos dependencias más                               |
| **B** | **Esquemas zod en `presentacion/` + `@nestjs/swagger` 12, que lee Standard Schema** | **Un esquema da el tipo, la validación y el contrato; las rutas salen de los controladores**       | **Depende de que zod siga implementando Standard JSON Schema**                                     |
| C     | nestjs-zod                                                                          | Integración completa                                                                               | No soporta NestJS 12                                                                               |
| D     | Registro manual de rutas con zod-to-openapi                                         | Sin NestJS en la generación                                                                        | Rutas descritas dos veces: en el controlador y en el registro                                      |
| **E** | **openapi-typescript (solo tipos) + el `ClienteHttp` propio tipado por ruta**       | **Cero código generado en ejecución; se conservan el tiempo límite, `X-Request-Id` y `Resultado`** | **Unas 70 líneas de tipos propios (`tipos-contrato.ts`) que hay que mantener**                     |
| F     | openapi-fetch / orval / hey-api                                                     | Cliente completo generado                                                                          | Otra dependencia de ejecución; duplica `ClienteHttp`. Se reabre si `tipos-contrato.ts` crece mucho |

## Decisión

B y E.

**Backend**

- Cada respuesta se describe con un esquema zod en la `presentacion/` de su módulo y se declara con
  `@ApiOkResponse({ standardSchema })` y afines. El método del controlador devuelve `z.output` de ese
  esquema. `ApiErroresComunes()` va en la clase; `FiltroErrores` toma su tipo de `esquemaErrorApi`.
- Los componentes llevan `.meta({ id })` con el prefijo del módulo (`SaludInforme`, `ReservasDetalle`):
  los ids son globales y zod falla si dos se repiten. Los transversales van sin prefijo (`ErrorApi`).
- Peticiones con cuerpo: `@Body({ schema, pipes: [StandardSchemaValidationPipe] })` de NestJS 12. Una sola
  declaración documenta el `requestBody` y valida (prueba de concepto hecha: documenta el componente,
  responde 400 si no cumple y descarta campos de más). La primera historia con cuerpo (#58) agrega el
  esquema `ErrorValidacion` (400 con errores por campo) y lo documenta en cada ruta con cuerpo.
- `pnpm build && pnpm contrato:generar` escribe `backend/openapi.json` (se sube al repositorio). El
  generador arma la app en modo _preview_, sin instanciar proveedores ni conectarse a nada. Corre en el
  CI, no en Render. Ningún módulo puede tener efectos al importarse (conexiones, `Sentry.init`).
- La API **no publica** Swagger UI ni el JSON: no hay `/docs` (lo prueba un e2e).

**Frontend**

- `pnpm build` corre `contrato:generar` (openapi-typescript) y escribe `contrato-api.gen.ts`.
- `ClienteHttp.obtener(ruta, esquema, opciones)`: la ruta debe existir en el contrato; los parámetros de
  ruta (`{id}`) son obligatorios si la ruta los tiene y se codifican (también los puntos) para que no
  cambien la ruta; la consulta sale del contrato. El esquema zod debe producir **exactamente** el tipo del
  contrato (igualdad, no solo asignabilidad): si el backend agrega, quita o cambia un campo, la llamada no
  compila. El cliente valida las respuestas 2xx con ese esquema.
- Límite conocido: la igualdad es de tipos, no de restricciones (`min`, formatos). El frontend no debe ser
  más estricto que el contrato; las restricciones se ponen en el esquema del backend.
- POST, PUT y PATCH se agregan a `ClienteHttp` con el mismo patrón (`CuerpoDe<R, M>`) en #58.

## Consecuencias

- CI falla si `openapi.json` no coincide con los controladores (prueba e2e y `git diff` en el job del
  backend) y si `contrato-api.gen.ts` no coincide con `openapi.json` (`git diff` en el job del frontend).
  Si se regenera, `tsc` marca cada adaptador cuyo esquema ya no coincide.
- Un e2e verifica que las respuestas reales (200, 503, 404) cumplen sus esquemas y que el contrato no
  referencia esquemas externos (el generador del frontend los descargaría).
- Cambiar una respuesta es: editar el esquema zod, regenerar en backend y frontend, ajustar lo que marque `tsc`.
- `@nestjs/swagger` trae `swagger-ui-dist` y este `@scarf/scarf`, cuyo `postinstall` envía telemetría:
  nunca se autoriza en `onlyBuiltDependencies`.
