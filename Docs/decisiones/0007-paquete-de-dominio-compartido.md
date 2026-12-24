# ADR-0007: Paquete de dominio compartido `@gesthor/dominio`

- Estado: aceptada (2026-12-09, historia #55, PR 139).
- Amplía `Docs/arquitectura/arquitectura-limpia.md`: aparece la carpeta `paquetes/`.

## Contexto

Backend y frontend tenían cada uno su `Dinero`, su `Resultado` y su `ErrorDominio`, con API distintas
(clase con `Resultado` en el backend, funciones sueltas en el frontend). Vienen el catálogo de módulos
(#60), el armador de plan (#77), los folios y los Workers: si el precio con IVA se calcula de dos
formas, la landing, la consola y la API muestran cifras distintas.

## Alternativas

|       | Opción                                                                    | A favor                                                                                               | En contra                                                                                                 |
| ----- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| A     | Copiar el archivo en cada paquete y vigilar que sean iguales              | Sin cambios de build                                                                                  | Sigue la duplicación; nada impide que diverjan                                                            |
| B     | Paquete que publica el código TypeScript sin compilar                     | Sin paso de build                                                                                     | Node no ejecuta `.ts` dentro de `node_modules`: el backend tendría que empaquetarse                       |
| **C** | **Paquete del workspace en ESM, compilado con `tsc` en `prepare`**        | **Un solo código para Node, navegador y Workers; `pnpm install` lo deja listo en CI, Render y local** | **Un paso de build más; el backend (CommonJS) lo carga con `require(esm)` de Node 22.12+**                |
| D     | Paquete dual ESM + CommonJS                                               | Funciona con Node antiguo                                                                             | Dos salidas, riesgo de cargar dos copias de la clase                                                      |
| E     | Condición `"source"` en `exports` o referencias de proyecto de TypeScript | Vite y Vitest leen el código fuente sin recompilar                                                    | Node y `nest build` no la entienden; dos caminos de resolución. Se puede sumar luego solo para desarrollo |

## Decisión

C.

- `paquetes/dominio` (`@gesthor/dominio`): `Dinero`, `Porcentaje`, modos de redondeo, reparto exacto,
  `formatearDinero`, `Resultado` y `ErrorDominio`. **Sin dependencias** de ningún tipo; ESLint lo exige.
- Se compila a `dist/` en `prepare`, que pnpm corre en cada `pnpm install` (también el filtrado de Render).
- Todas las capas que pueden usar el dominio pueden importar `@gesthor/dominio`. dependency-cruiser lo ve
  como dependencia npm (`preserveSymlinks`) y eslint-plugin-boundaries como paquete externo.
- `Dinero` es una clase inmutable: montos en centavos `bigint`, `toJSON` como texto decimal exacto
  (`"125000.50"`, apto para `numeric(18,2)`). Son errores de programación y lanzan excepción: mezclar
  monedas, centavos que no son `bigint`, una moneda desconocida o un monto fuera de `numeric(18,2)`.
  Lo esperable (texto inválido, monto negativo del cliente, reparto imposible) devuelve `Resultado`.
  Los montos que manda el cliente se leen con `Dinero.deTextoNoNegativo`.
- Los mensajes de error nunca copian la entrada del usuario (tamaño, datos personales en logs).
- Porcentajes entre 0 % y 100 %, en partes por millón (4 decimales: alcanza para tarifas por mil como el ICA).
  Redondeo por defecto: mitad alejada de cero (comercial); también `mitad-par` y `truncar`.
- Reparto por mayor resto (Hamilton): la suma de las partes siempre es el total; lo prueban pruebas de propiedad.

## Qué entra en el paquete

Solo objetos de valor y utilidades transversales sin estado de negocio: `Dinero`, `Porcentaje`,
`Resultado` y, más adelante, `RangoFechas` o la fecha hotelera. Nunca entidades de un módulo ni reglas
fiscales concretas (tarifas de IVA, exenciones): esas viven en su módulo. `formatearDinero` entra porque
es ECMAScript puro (`Intl`) y evita que cada pantalla formatee distinto. Agregar algo al paquete pasa
por el agente `arquitecto`.

### Precisión (#63): datos de referencia nacionales

`@gesthor/dominio` admite también datos de referencia públicos, estables y sin estado de negocio que usan
varios módulos y que el backend debe validar: hoy la DIVIPOLA del DANE (`DEPARTAMENTOS`, `municipiosDe`,
`nombreLugar`, `lugarDeMunicipio`). Alternativas descartadas: copiarla en backend y frontend (diverge), una
tabla en PostgreSQL (el registro sin sesión necesitaría un endpoint público) o un paquete aparte (otro build
para un solo archivo). La base guarda solo el código de 5 dígitos (`sedes.municipio_codigo`); el nombre se
deriva al leer y nunca es llave. Actualizar la lista es regenerar `datos-divipola.ts` desde la fuente de su
cabecera; un código retirado se mantiene mientras haya filas que lo usen, y la API lo devuelve como
`municipio: null` para que el dueño vuelva a elegir. `municipioDeNombre` es transitoria (el registro aún
envía el nombre) y se retira en #178. Otros datos de referencia (CIIU, países ISO) pasan por el arquitecto
con este mismo criterio.

### Precisión (#71): días del calendario

`Fecha` es un día sin hora ni zona, como texto `AAAA-MM-DD` con marca de tipo. Entra al paquete porque tarifas,
reservas y disponibilidad cuentan noches igual en la API y en la pantalla, y un `Date` se corre un día según la zona.
Es texto y no una clase: viaja sin convertir en JSON y en una columna `date`, y se ordena con `<`. `fechaEn` recibe la
zona; la hora de cierre del día hotelero (auditoría nocturna) no va aquí, es una regla de su módulo.

### Precisión (#72): documento y teléfono

`Documento` y `leerTelefono` entran al paquete porque la API y la pantalla deben normalizar igual: con el número
normalizado se calcula la huella que encuentra al huésped (ADR-0015). Por eso **cambiar cómo `leerDocumento` normaliza un
número deja fichas sin encontrar**: exige recalcular las huellas guardadas en la misma entrega.

## Consecuencias

- Un cambio en el dominio compartido corre su propio CI (`ci-paquetes.yml`) y rompe el build de quien lo use mal.
- Node 22.12 o superior es obligatorio (ya lo fija `engines`).
- En el backend, `Dinero.sumar` y `restar` ya no devuelven `Resultado`: devuelven `Dinero` y lanzan
  `TypeError` si se mezclan monedas.
- En desarrollo, backend y frontend leen `dist/`: tras editar `paquetes/dominio/src` hay que recompilar
  (`pnpm --filter @gesthor/dominio build`).
- Los paquetes de `paquetes/` corren su `prepare` en cada instalación, también en Render, aunque
  `onlyBuiltDependencies` no los nombre: cualquier cambio en sus `scripts` pasa por el agente de seguridad.
- El backend solo importa los paquetes por su nombre (`paquetes-solo-por-nombre` en dependency-cruiser).
- Los Workers (#57) importan el mismo paquete.
