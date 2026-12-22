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

/** El nombre de cada tipo; los que ya no existen se numeran si son varios, para no confundir sus precios. */
function nombrar(precios: readonly Carga[], nombreDe: NombreDe): (id: unknown) => string {
  const sinNombre = precios.map((p) => p.tipoId).filter((id) => nombreDe(id) === null);
  return (id) =>
    nombreDe(id) ??
    (sinNombre.length > 1
      ? `un tipo eliminado (${sinNombre.indexOf(id) + 1})`
      : 'un tipo eliminado');
}

/** Los precios que cambiaron, cada uno con el que había (`CambioPrecio` de tarifas). */
export function cambiosDePrecio(precios: unknown, nombreDe: NombreDe): readonly Cambio[] {
  const cambiados = lista(precios);
  const nombre = nombrar(cambiados, nombreDe);
  return cambiados.flatMap((p) =>
    comparar(
      nombre(p.tipoId),
      { precio: p.anterior, porPersonas: objeto(p.porPersonasAnterior) },
      { precio: p.precio, porPersonas: objeto(p.porPersonas) },
    ),
  );
}

/** Los de una temporada entera: todos aparecen al crearla y todos se van al eliminarla. */
export function preciosDeTemporada(
  precios: unknown,
  nombreDe: NombreDe,
  hecho: 'creada' | 'eliminada',
): readonly Cambio[] {
  const puestos = lista(precios);
  const nombre = nombrar(puestos, nombreDe);
  return puestos.flatMap((p) => {
    const nada = { precio: null, porPersonas: {} };
    const puesto = { precio: p.precio, porPersonas: objeto(p.porPersonas) };
    const de = nombre(p.tipoId);
    return hecho === 'creada' ? comparar(de, nada, puesto) : comparar(de, puesto, nada);
  });
}
