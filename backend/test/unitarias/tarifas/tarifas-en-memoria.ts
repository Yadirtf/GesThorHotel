import { Dinero, type Fecha, leerFecha } from '@gesthor/dominio';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  CambiosTarifas,
  RepositorioTarifas,
} from '../../../src/modulos/tarifas/aplicacion/puertos/tarifario';
import { aplicarCambios } from '../../../src/modulos/tarifas/dominio/politica-precios';
import type { Tarifario, Temporada } from '../../../src/modulos/tarifas/dominio/tarifario';

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const fecha = (texto: string): Fecha => {
  const leida = leerFecha(texto);
  if (!leida) throw new Error(texto);
  return leida;
};
export const precio = (tipo: number, pesos: bigint) => ({
  tipoId: uuid(tipo),
  precio: Dinero.dePesos(pesos),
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
  precios: [precio(1, pesos)],
});

/** Las tarifas de una sede en memoria: guarda lo que escriben los casos de uso y sus eventos. */
export function tarifasEnMemoria(inicial: Partial<Tarifario> = {}) {
  let actual: Tarifario = { base: [], temporadas: [], ...inicial };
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
    actualizarTemporada: ({ temporadaId, nombre, desde, hasta }) =>
      enTemporada(temporadaId, (t) => ({ ...t, nombre, desde, hasta })),
    cambiarPrecios: (id, c) =>
      enTemporada(id, (t) => ({ ...t, precios: aplicarCambios(t.precios, c) })),
    eliminarTemporada: (id) =>
      poner({ temporadas: actual.temporadas.filter((t) => t.temporadaId !== id) }),
    registrar: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
  const repositorio: RepositorioTarifas = {
    leer: () => Promise.resolve(actual),
    cambiar: (_contexto, trabajo) => trabajo(cambios, actual),
  };
  return { repositorio, eventos, actual: () => actual };
}
