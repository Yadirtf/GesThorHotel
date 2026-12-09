import { type Job, UnrecoverableError, Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { EntregaAbandonada, EntregaNoDisponible } from '../../aplicacion/eventos/errores-entrega';
import type { ProcesarEntrega } from '../../aplicacion/eventos/procesar-entrega';
import type { Entrega } from '../../aplicacion/puertos/eventos';
import {
  type DatosTrabajo,
  esperaReintento,
  idTrabajo,
  NOMBRE_COLA,
  OPCIONES_TRABAJO,
} from './cola-bullmq';

const NOMBRE_MANEJADOR = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;

/** Redis no es de confianza: solo se aceptan ids, y el evento se busca en la base. */
const esquemaTrabajo = z.strictObject({
  eventoId: z.uuid(),
  manejador: z.string().max(100).regex(NOMBRE_MANEJADOR),
});

/** Valida el trabajo y que su id sea el de su entrega: así nadie lo copia con otro id ni lo suplanta. */
export function aEntrega(trabajo: Pick<Job<unknown>, 'id' | 'data'>): Entrega {
  const resultado = esquemaTrabajo.safeParse(trabajo.data);
  if (!resultado.success || trabajo.id !== idTrabajo(resultado.data)) {
    throw new UnrecoverableError('Trabajo con forma inesperada');
  }
  return resultado.data;
}

/**
 * Procesa un trabajo. Los fallos del manejador los cuenta y abandona la base. Si la entrega nunca estuvo
 * confirmada o esta instancia no conoce a su manejador, se abandona y se avisa en el último intento.
 */
export async function procesarTrabajo(
  trabajo: Job<DatosTrabajo>,
  procesar: ProcesarEntrega,
): Promise<void> {
  const entrega = aEntrega(trabajo);
  try {
    await procesar.ejecutar(entrega);
  } catch (error) {
    if (error instanceof EntregaAbandonada) throw new UnrecoverableError(error.message);
    const ultimo = trabajo.attemptsMade + 1 >= (OPCIONES_TRABAJO.attempts ?? 1);
    // Ocupada: alguien la está ejecutando; nunca se abandona desde aquí (el reconciliador la retoma).
    if (error instanceof EntregaNoDisponible && error.motivo !== 'ocupada' && ultimo) {
      await procesar.abandonar(entrega, error);
    }
    throw error;
  }
}

/** Consumidor de la cola con la espera de reintentos de esperaReintento. */
export function crearConsumidor(
  conexion: Redis,
  procesar: ProcesarEntrega,
  concurrencia = 5,
): Worker<DatosTrabajo> {
  return new Worker<DatosTrabajo>(NOMBRE_COLA, (trabajo) => procesarTrabajo(trabajo, procesar), {
    connection: conexion,
    concurrency: concurrencia,
    settings: { backoffStrategy: esperaReintento },
  });
}
