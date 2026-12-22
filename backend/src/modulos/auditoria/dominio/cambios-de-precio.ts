import { type Carga, lista, objeto, valorSimple } from './leer-carga';
import type { CampoCambiado, Cambio } from './movimiento';

type NombreDe = (id: unknown) => string | null;

const CAMPOS = [
  ['precio', ({ precio }) => precio],
  ['precioUnaPersona', ({ porPersonas }) => porPersonas.una],
  ['precioAdicional', ({ porPersonas }) => objeto(porPersonas.adicional).precio],
  ['personasIncluidas', ({ porPersonas }) => objeto(porPersonas.adicional).incluidas],
] as const satisfies readonly (readonly [
  CampoCambiado,
  (p: { precio: unknown; porPersonas: Carga }) => unknown,
])[];

const comparar = (
  de: string | null,
  antes: { precio: unknown; porPersonas: Carga },
  despues: { precio: unknown; porPersonas: Carga },
): readonly Cambio[] =>
  CAMPOS.map(([campo, leer]) => ({
    campo,
    de,
    antes: valorSimple(leer(antes)),
    despues: valorSimple(leer(despues)),
  })).filter(({ antes, despues }) => antes !== despues);

/** Los precios que cambiaron, cada uno con el que había (`CambioPrecio` de tarifas). */
export const cambiosDePrecio = (precios: unknown, nombreDe: NombreDe): readonly Cambio[] =>
  lista(precios).flatMap((p) =>
    comparar(
      nombreDe(p.tipoId),
      { precio: p.anterior, porPersonas: objeto(p.porPersonasAnterior) },
      { precio: p.precio, porPersonas: objeto(p.porPersonas) },
    ),
  );

/** Los de una temporada entera: todos aparecen al crearla y todos se van al eliminarla. */
export const preciosDeTemporada = (
  precios: unknown,
  nombreDe: NombreDe,
  hecho: 'creada' | 'eliminada',
): readonly Cambio[] =>
  lista(precios).flatMap((p) => {
    const nada = { precio: null, porPersonas: {} };
    const puesto = { precio: p.precio, porPersonas: objeto(p.porPersonas) };
    const de = nombreDe(p.tipoId);
    return hecho === 'creada' ? comparar(de, nada, puesto) : comparar(de, puesto, nada);
  });
