# @gesthor/dominio

Dominio compartido de GesThorHotel: el mismo código en backend (Node), frontend (navegador) y Workers.
**No tiene dependencias** (ESLint lo exige) y nunca usa `number` para dinero. Ver
[ADR-0007](../../Docs/decisiones/0007-paquete-de-dominio-compartido.md).

| Exporta                                                                          | Para qué                                                                                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Dinero`                                                                         | Montos en centavos `bigint`, inmutables: sumar, restar, multiplicar, comparar, `porcentaje`, `redondearAPesos`, `aTexto`/`toJSON` (`"125000.50"`) |
| `Porcentaje`                                                                     | Tasas exactas en partes por millón (`"19"`, `"0,966"`); `porcentajeDePuntos(19n)` para constantes                                                 |
| `ModoRedondeo`                                                                   | `mitad-alejada-de-cero` (por defecto, comercial), `mitad-par` (bancario) y `truncar`                                                              |
| `repartirEnPartes`, `repartirProporcional`                                       | Dividir cuentas o prorratear pagos: la suma de las partes siempre es el total                                                                     |
| `formatearDinero`                                                                | `"$ 1.250.000"` con `Intl`, sin pasar por float                                                                                                   |
| `Fecha`, `leerFecha`, `sumarDias`, `diasEntre`, `fechaEn`                        | Días del calendario como texto `AAAA-MM-DD`, sin hora ni zona: se comparan con `<` y nunca se corren un día                                       |
| `Nit`, `digitoVerificacion`                                                      | NIT colombiano con su dígito de verificación (pesos de la DIAN): `Nit.deTexto("800.197.268-4")`, `aTexto()`, `aTextoLegible()`                    |
| `Resultado`, `exito`, `fallo`, `mapearResultado`, `ErrorDominio`, `errorDominio` | Errores esperables sin excepciones                                                                                                                |

```ts
import { Dinero, porcentajeDePuntos, repartirEnPartes } from '@gesthor/dominio';

const tarifa = Dinero.dePesos(150_000n);
const iva = tarifa.porcentaje(porcentajeDePuntos(19n)); // 28 500,00
const partes = repartirEnPartes(tarifa.sumar(iva), 3); // 59 500,00 × 3, sin perder centavos
```

## Scripts

`pnpm install` lo compila (`prepare`) a `dist/`, que es lo que importan los demás paquetes. Si cambias
el código, corre `pnpm --filter @gesthor/dominio build` (o `pnpm install`) antes de probar backend o frontend.

| Script  | Qué hace                                                                                      |
| ------- | --------------------------------------------------------------------------------------------- |
| `build` | `tsc` a `dist/` (ESM + tipos)                                                                 |
| `lint`  | ESLint estricto con tipos, archivos ≤ 200 líneas, sin dependencias y sin `number` para dinero |
| `test`  | Unitarias y pruebas de propiedad (fast-check) con cobertura ≥ 95 %                            |
