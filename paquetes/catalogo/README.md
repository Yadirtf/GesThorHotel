# @gesthor/catalogo

Qué sabe hacer GesThorHotel (módulos, dependencias, IVA) y cómo se calcula el precio de un plan
([ADR-0011](../../Docs/decisiones/0011-catalogo-de-modulos-y-derechos.md)). Los planes y sus precios **no** van aquí: los
publica el operador desde la consola y se leen con `leerOferta`
([ADR-0020](../../Docs/decisiones/0020-planes-y-precios-desde-la-consola.md)). Solo depende de `@gesthor/dominio`, así que
la consola, la página pública, la API y los Workers calculan el mismo precio con el mismo código.

```ts
import { CATALOGO_VIGENTE, cotizarPlan, leerOferta } from '@gesthor/catalogo';

const oferta = leerOferta(CATALOGO_VIGENTE, respuestaDeLaApi);
if (!oferta.ok) throw new Error(oferta.error[0]?.mensaje); // todos los problemas, con su campo

const r = cotizarPlan(oferta.valor, { planId, sedes: [{ habitaciones: 25, modulos: [] }] });
if (r.ok) {
  r.valor.total; // Dinero: subtotal + IVA redondeado a pesos
} else {
  r.error.mensaje; // "Ese plan ya no se ofrece"
}
```

| Regla        | Valor                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------ |
| Plan         | Precio por habitación con un mínimo por sede; incluye el núcleo y los módulos que diga     |
| Sueltos      | Precio fijo mensual por sede; se suman a un plan que no los trae                           |
| En camino    | Lo que no está `disponible` se muestra, pero no se puede contratar                         |
| Dependencias | En la misma sede, directas e indirectas; sin ciclos (lo valida `crearCatalogo`)            |
| IVA          | Una vez sobre el subtotal, redondeo comercial a pesos                                      |
| Límites      | 1 a 200 sedes, 1 a 5.000 habitaciones por sede; los de la oferta están en `LIMITES_OFERTA` |
| Versiones    | `src/datos/`: una publicada no se edita (lo vigila una huella en las pruebas)              |

## Lo que falta validar

- La tasa de IVA (19 %) solo sirve para mostrar: la DIAN trata la nube (SaaS) como excluida y debe
  confirmarlo un contador. Mientras `ivaConfirmado` sea falso no hay cobro real (#75).
- Lo que se cobra lo calcula el núcleo con las habitaciones de su inventario; en el navegador
  `cotizarPlan` solo muestra.

## Publicar una versión nueva

1. Crear `src/datos/modulos-AAAA-MM-DD.ts` y agregarla al final de `VERSIONES` en `src/datos/versiones.ts`.
2. Agregar su huella en `test/versiones.test.ts` (la prueba muestra el valor si falta).
3. Un código que se deja de vender va a `CODIGOS_RETIRADOS`; nunca se reutiliza.
