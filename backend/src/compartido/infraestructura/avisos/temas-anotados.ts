import { type TemaAviso, temasDeEvento } from '../../dominio/temas-de-evento';
import type { EventoDominio } from '../../dominio/evento-dominio';
import type { Transaccion } from '../base-datos/transaccion';

/** Lo que cada transacción abierta va a cambiar. Se olvida solo cuando la transacción termina. */
const anotados = new WeakMap<Transaccion, Set<TemaAviso>>();

/** Lo llama registrarEventos: nadie tiene que acordarse de avisar al guardar un cambio (ADR-0023). */
export function anotarTemas(tx: Transaccion, eventos: readonly EventoDominio[]): void {
  const temas = eventos.flatMap((evento) => temasDeEvento(evento.tipo));
  if (temas.length === 0) return;
  const previos = anotados.get(tx) ?? new Set<TemaAviso>();
  for (const tema of temas) previos.add(tema);
  anotados.set(tx, previos);
}

export const temasAnotados = (tx: Transaccion): readonly TemaAviso[] => [
  ...(anotados.get(tx) ?? []),
];
