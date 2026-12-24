import { Dinero, type Fecha, leerFecha } from '@gesthor/dominio';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  CambiosTarifas,
  RepositorioTarifas,
} from '../../../src/modulos/tarifas/aplicacion/puertos/tarifario';
import { aplicarCambios } from '../../../src/modulos/tarifas/dominio/politica-precios';
import type {
  Plan,
  PorPersonas,
  PrecioTipo,
  Tarifario,
  Temporada,
} from '../../../src/modulos/tarifas/dominio/tarifario';

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const fecha = (texto: string): Fecha => {
  const leida = leerFecha(texto);
  if (!leida) throw new Error(texto);
  return leida;
};
export const precio = (
  tipo: number,
  pesos: bigint,
  porPersonas: PorPersonas | null = null,
): PrecioTipo => ({ tipoId: uuid(tipo), precio: Dinero.dePesos(pesos), porPersonas });
/** Una sola persona paga `una`; cada una sobre `incluidas` suma `adicional`. */
export const segun = (una: bigint | null, incluidas?: number, adicional?: bigint): PorPersonas => ({
  una: una === null ? null : Dinero.dePesos(una),
  adicional:
    incluidas === undefined || adicional === undefined
      ? null
      : { incluidas, precio: Dinero.dePesos(adicional) },
});
export const temporada = (
  n: number,
  desde: string,
  hasta: string,
  pesos = 180_000n,
): Temporada => ({
  temporadaId: uuid(n),
  nombre: `Temporada ${n}`,
  desde: fecha(desde),
  hasta: fecha(hasta),
  estanciaMinima: null,
  precios: [precio(1, pesos)],
});

export const plan = (n: number, cambios: Partial<Plan> = {}): Plan => ({
  planId: uuid(n),
  nombre: `Plan ${n}`,
  suplemento: Dinero.dePesos(20_000n),
  descuento: null,
  noReembolsable: false,
  convenio: false,
  ...cambios,
});

/** Las tarifas de una sede en memoria: guarda lo que escriben los casos de uso y sus eventos. */
export function tarifasEnMemoria(inicial: Partial<Tarifario> = {}) {
  let actual: Tarifario = { base: [], temporadas: [], planes: [], ...inicial };
  const convenios = new Map<string, string>();
  const archivados = new Set<string>();
  const eventos: EventoDominio[] = [];
  const poner = (cambios: Partial<Tarifario>): Promise<void> => {
    actual = { ...actual, ...cambios };
    return Promise.resolve();
  };
  const enTemporada = (id: string, cambiar: (t: Temporada) => Temporada) =>
    poner({
      temporadas: actual.temporadas.map((t) => (t.temporadaId === id ? cambiar(t) : t)),
    });
  const cambios: CambiosTarifas = {
    cambiarBase: (c) => poner({ base: aplicarCambios(actual.base, c) }),
    crearTemporada: (t) => poner({ temporadas: [...actual.temporadas, t] }),
    actualizarTemporada: ({ temporadaId, nombre, desde, hasta, estanciaMinima }) =>
      enTemporada(temporadaId, (t) => ({ ...t, nombre, desde, hasta, estanciaMinima })),
    cambiarPrecios: (id, c) =>
      enTemporada(id, (t) => ({ ...t, precios: aplicarCambios(t.precios, c) })),
    eliminarTemporada: (id) =>
      poner({ temporadas: actual.temporadas.filter((t) => t.temporadaId !== id) }),
    crearPlan: (plan) => poner({ planes: [...actual.planes, plan] }),
    ajustarPlan: (plan) =>
      poner({ planes: actual.planes.map((p) => (p.planId === plan.planId ? plan : p)) }),
    archivarPlan: (id) => {
      archivados.add(id);
      const suyas = [...convenios].flatMap(([compania, planId]) => (planId === id ? compania : []));
      for (const compania of suyas) convenios.delete(compania);
      return poner({ planes: actual.planes.filter((p) => p.planId !== id) }).then(() => suyas);
    },
    estaArchivado: (id) => Promise.resolve(archivados.has(id)),
    convenioDe: (id) => Promise.resolve(convenios.get(id) ?? null),
    cambiarConvenio: (id, planId) => {
      if (planId === null) convenios.delete(id);
      else convenios.set(id, planId);
      return Promise.resolve();
    },
    registrar: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
  const repositorio: RepositorioTarifas = {
    leer: (_contexto, id) =>
      Promise.resolve({ ...actual, convenio: (id && convenios.get(id)) ?? null }),
    cambiar: (_contexto, trabajo) => trabajo(cambios, actual),
  };
  return { repositorio, eventos, actual: () => actual };
}
