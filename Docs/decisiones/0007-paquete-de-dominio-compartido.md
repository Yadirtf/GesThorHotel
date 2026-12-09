# ADR-0007: Paquete de dominio compartido `@gesthor/dominio`

- Estado: propuesta (2026-12-09, historia #55). Queda aceptada al fusionar su PR.
- Amplía `Docs/arquitectura/arquitectura-limpia.md`: aparece la carpeta `paquetes/`.

## Contexto

Backend y frontend tenían cada uno su `Dinero`, su `Resultado` y su `ErrorDominio`, con API distintas
(clase con `Resultado` en el backend, funciones sueltas en el frontend). Vienen el catálogo de módulos
(#60), el armador de plan (#77), los folios y los Workers: si el precio con IVA se calcula de dos
formas, la landing, la consola y la API muestran cifras distintas.

## Alternativas

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| A | Copiar el archivo en cada paquete y vigilar que sean iguales | Sin cambios de build | Sigue la duplicación; nada impide que diverjan |
| B | Paquete que publica el código TypeScript sin compilar | Sin paso de build | Node no ejecuta `.ts` dentro de `node_modules`: el backend tendría que empaquetarse |
| **C** | **Paquete del workspace en ESM, compilado con `tsc` en `prepare`** | **Un solo código para Node, navegador y Workers; `pnpm install` lo deja listo en CI, Render y local** | **Un paso de build más; el backend (CommonJS) lo carga con `require(esm)` de Node 22.12+** |
| D | Paquete dual ESM + CommonJS | Funciona con Node antiguo | Dos salidas, riesgo de cargar dos copias de la clase |

## Decisión

C.

- `paquetes/dominio` (`@gesthor/dominio`): `Dinero`, `Porcentaje`, modos de redondeo, reparto exacto,
  `formatearDinero`, `Resultado` y `ErrorDominio`. **Sin dependencias** de ningún tipo; ESLint lo exige.
- Se compila a `dist/` en `prepare`, que pnpm corre en cada `pnpm install` (también el filtrado de Render).
- Todas las capas que pueden usar el dominio pueden importar `@gesthor/dominio`. dependency-cruiser lo ve
  como dependencia npm (`preserveSymlinks`) y eslint-plugin-boundaries como paquete externo.
- `Dinero` es una clase inmutable: montos en centavos `bigint`, `toJSON` como texto decimal exacto
  (`"125000.50"`, apto para `numeric(18,2)`). Mezclar monedas es un error de programación y lanza
  `TypeError`; lo esperable (texto inválido, reparto imposible) devuelve `Resultado`.
- Porcentajes en partes por millón (4 decimales: alcanza para tarifas por mil como el ICA).
  Redondeo por defecto: mitad alejada de cero (comercial); también `mitad-par` y `truncar`.
- Reparto por mayor resto (Hamilton): la suma de las partes siempre es el total; lo prueban pruebas de propiedad.

## Consecuencias

- Un cambio en el dominio compartido corre su propio CI (`ci-paquetes.yml`) y rompe el build de quien lo use mal.
- Node 22.12 o superior es obligatorio (ya lo fija `engines`).
- Los Workers (#57) importan el mismo paquete.
