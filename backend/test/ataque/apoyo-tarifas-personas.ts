import { expect } from 'vitest';
import type { Llamar } from './apoyo-invitaciones';
import { sembrarTarifa, sinFuga, type TarifaSembrada, TARIFAS, TEMPORADAS } from './apoyo-tarifas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al precio según las personas (#194). */
export const SEGUN = { una: '90000', adicional: { incluidas: 2, precio: '40000' } };
export const SEGUN_LEIDO = { una: '90000.00', adicional: { incluidas: 2, precio: '40000.00' } };

/** Columnas y códigos de #194: ni en una respuesta ni en el registro. */
export const FUGA_PERSONAS =
  /precio_una|personas_incluidas|precio_adicional|_adicional"|\b23514\b|\b22003\b|\b22P02\b|check constraint|out of range/;

/** Un precio con su esquema; sin tercer argumento, como lo manda una app anterior a #194. */
export const fila = (tipoId: string, precio: unknown, ...esquema: readonly unknown[]) =>
  esquema.length > 0 ? { tipoId, precio, porPersonas: esquema[0] } : { tipoId, precio };

export function limpia(r: Respuesta, estado: number, muestra: string): void {
  sinFuga(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_PERSONAS);
}

/** Un tipo que cobra por personas en su precio base y en una temporada. */
export async function sembrarPorPersonas(llamar: Llamar): Promise<TarifaSembrada> {
  const mia = await sembrarTarifa(llamar);
  const precios = [fila(mia.tipoId, '120000', SEGUN)];
  for (const ruta of [TARIFAS, `${TEMPORADAS}/${mia.temporadaId}`]) {
    limpia(await llamar('PATCH', ruta, { precios }), 200, `siembra ${ruta}`);
  }
  return mia;
}

interface Leidas {
  readonly base: { readonly tipoId: string }[];
  readonly temporadas: { readonly temporadaId: string; readonly precios: { tipoId: string }[] }[];
}
/** Lo que GET dice del tipo: su precio base y el de la temporada. */
export async function leidoDe(llamar: Llamar, { tipoId, temporadaId }: TarifaSembrada) {
  const r = await llamar('GET', TARIFAS);
  limpia(r, 200, 'leer');
  const { base, temporadas } = r.json as unknown as Leidas;
  const deTipo = (lista: readonly { readonly tipoId: string }[] = []) =>
    lista.find((p) => p.tipoId === tipoId);
  return {
    base: deTipo(base),
    temporada: deTipo(temporadas.find((t) => t.temporadaId === temporadaId)?.precios),
  };
}
