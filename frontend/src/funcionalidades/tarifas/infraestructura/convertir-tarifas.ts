import { Dinero, exito, fallo, type Fecha, leerFecha, type Resultado } from '@gesthor/dominio';

import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { Plan } from '../dominio/planes';
import type { PorPersonas } from '../dominio/precio-por-personas';
import type { CambioPrecio, ErrorTarifas, PrecioDeTipo, Temporada } from '../dominio/tarifas';
import type { PlanApi, PrecioApi, TemporadaApi } from './esquemas-tarifas';
import { traducirErrorTarifas } from './traducir-error-tarifas';

/** Una fecha o un monto que no se entienden: la respuesta entera se descarta, nunca se muestra a medias. */
class RespuestaIlegible extends Error {}

export const aFecha = (texto: string): Fecha => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new RespuestaIlegible();
  return fecha;
};
const aDinero = (texto: string): Dinero => {
  const monto = Dinero.deTextoNoNegativo(texto);
  if (!monto.ok) throw new RespuestaIlegible();
  return monto.valor;
};
export const aPrecio = ({ tipoId, precio, porPersonas }: PrecioApi): PrecioDeTipo => ({
  tipoId,
  precio: aDinero(precio),
  porPersonas: porPersonas && {
    una: porPersonas.una === null ? null : aDinero(porPersonas.una),
    adicional: porPersonas.adicional && {
      incluidas: porPersonas.adicional.incluidas,
      precio: aDinero(porPersonas.adicional.precio),
    },
  },
});
export const aTemporada = ({ desde, hasta, precios, ...resto }: TemporadaApi): Temporada => ({
  ...resto,
  desde: aFecha(desde),
  hasta: aFecha(hasta),
  precios: precios.map(aPrecio),
});

export const aPlan = ({ suplemento, ...plan }: PlanApi): Plan => ({
  ...plan,
  suplemento: suplemento === null ? null : aDinero(suplemento),
});

/** Los montos viajan como texto exacto, nunca como number. */
const enviarPersonas = (porPersonas: PorPersonas | null) =>
  porPersonas && {
    una: porPersonas.una?.aTexto() ?? null,
    adicional: porPersonas.adicional && {
      incluidas: porPersonas.adicional.incluidas,
      precio: porPersonas.adicional.precio.aTexto(),
    },
  };
export const enviarPrecio = ({ tipoId, precio, porPersonas }: CambioPrecio) => ({
  tipoId,
  precio: precio?.aTexto() ?? null,
  ...(porPersonas === undefined ? {} : { porPersonas: enviarPersonas(porPersonas) }),
});
/** Donde un precio no se puede quitar. */
export const enviarPuestos = (precios: readonly CambioPrecio[]) =>
  precios
    .map(enviarPrecio)
    .flatMap(({ precio, ...p }) => (precio === null ? [] : [{ ...p, precio }]));

export async function convertir<A, T>(
  respuesta: Promise<Resultado<A, ErrorHttp>>,
  leer: (valor: A) => T,
): Promise<Resultado<T, ErrorTarifas>> {
  const r = await respuesta;
  if (!r.ok) return fallo(traducirErrorTarifas(r.error));
  try {
    return exito(leer(r.valor));
  } catch (causa) {
    if (causa instanceof RespuestaIlegible) return fallo({ tipo: 'inesperado' });
    throw causa;
  }
}
