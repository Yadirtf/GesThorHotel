# @gesthor/catalogo

Catálogo de módulos de GesThorHotel: qué se vende, cuánto cuesta por sede y de qué depende cada módulo
([ADR-0011](../../Docs/decisiones/0011-catalogo-de-modulos-y-derechos.md)). Solo depende de `@gesthor/dominio`,
así que la landing, la consola, la API y los Workers calculan el mismo precio con el mismo código.

```ts
import { CATALOGO_VIGENTE, agregarModulo, cotizarPlan } from '@gesthor/catalogo';

// En el armador de plan: encender un módulo enciende lo que necesita.
const modulos = agregarModulo(CATALOGO_VIGENTE, [], 'facturacion-electronica');

const r = cotizarPlan(CATALOGO_VIGENTE, { sedes: [{ habitaciones: 25, modulos }] });
if (r.ok) {
  r.valor.total; // Dinero: subtotal + IVA redondeado a pesos
} else {
  r.error.mensaje; // "Lavandería necesita Servicios configurables en la sede 1"
}
```

| Regla        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Núcleo       | Siempre incluido, no se lista en el plan. $6.000 por habitación, mínimo $99.000 por sede                            |
| Opcionales   | Precio fijo mensual por sede; solo los `disponible` se pueden contratar                                             |
| Dependencias | En la misma sede, directas e indirectas; sin ciclos (lo valida `crearCatalogo`)                                     |
| IVA          | Una vez sobre el subtotal, redondeo comercial a pesos                                                               |
| Límites      | 1 a 200 sedes, 1 a 5.000 habitaciones por sede                                                                      |
| Versiones    | `src/datos/`: una publicada no se edita (lo vigila una huella en las pruebas); un precio nuevo es una versión nueva |

## Lo que falta validar

- Los precios de los módulos opcionales son provisionales hasta #43.
- La tasa de IVA (19 %) solo sirve para mostrar: la DIAN trata la nube (SaaS) como excluida y debe
  confirmarlo un contador. Mientras `ivaConfirmado` sea falso no hay cobro real (#75).
- Lo que se cobra lo calcula el núcleo con las habitaciones de su inventario; en el navegador
  `cotizarPlan` solo muestra.

## Publicar una versión nueva

1. Crear `src/datos/modulos-AAAA-MM-DD.ts` y agregarla al final de `VERSIONES` en `src/datos/versiones.ts`.
2. Agregar su huella en `test/versiones.test.ts` (la prueba muestra el valor si falta).
3. Un código que se deja de vender va a `CODIGOS_RETIRADOS`; nunca se reutiliza.
