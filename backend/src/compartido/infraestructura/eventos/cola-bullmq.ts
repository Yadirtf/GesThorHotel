import type { JobsOptions, Queue } from 'bullmq';
import { type ColaEventos, type Entrega, MAXIMO_INTENTOS } from '../../aplicacion/puertos/eventos';

export const NOMBRE_COLA = 'eventos';

const HORA_MS = 60 * 60 * 1000;
const DIA_S = 24 * 60 * 60;

/**
 * Espera antes del reintento n: 2 s, 4 s, 8 s… hasta 1 h. Con 25 intentos una entrega insiste unas
 * 15 horas antes de abandonarse: alcanza para una caída larga de CONTA, Wompi o MinCIT. El tope real de
 * intentos de un manejador lo cuenta la base (MAXIMO_INTENTOS); este es el de la cola.
 */
export const esperaReintento = (intentosHechos: number): number =>
  Math.min(2_000 * 2 ** Math.max(intentosHechos - 1, 0), HORA_MS);

/**
 * Los trabajos solo llevan ids, así que pesan poco. Los terminados se borran pronto (la base es la que
 * sabe qué se procesó) y los fallidos se guardan 7 días, como máximo 1.000, para revisarlos.
 */
export const OPCIONES_TRABAJO: JobsOptions = {
  attempts: MAXIMO_INTENTOS,
  backoff: { type: 'custom' },
  removeOnComplete: { count: 1_000 },
  removeOnFail: { age: 7 * DIA_S, count: 1_000 },
};

/** Lo que viaja por Redis: nada más que la entrega. El evento se lee de la base al procesarlo. */
export interface DatosTrabajo {
  readonly eventoId: string;
  readonly manejador: string;
}

/** BullMQ no admite «:» en el id; «__» no aparece en un uuid ni en un nombre de manejador. */
export const idTrabajo = (entrega: Entrega): string => `${entrega.eventoId}__${entrega.manejador}`;

/** Con Redis caído BullMQ espera la conexión sin fin: pasado esto se da por fallido y se pospone. */
const LIMITE_ENCOLAR_MS = 5_000;

async function conLimite<T>(promesa: Promise<T>, ms: number): Promise<T> {
  let temporizador: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new Error('La cola no respondió a tiempo')), ms);
  });
  try {
    return await Promise.race([promesa, limite]);
  } finally {
    clearTimeout(temporizador);
  }
}

/** Adaptador de ColaEventos sobre BullMQ: el id del trabajo sale de la entrega (idempotencia). */
export class ColaEventosBullMq implements ColaEventos {
  constructor(
    private readonly cola: Queue<DatosTrabajo>,
    private readonly opciones: JobsOptions = OPCIONES_TRABAJO,
    private readonly limiteMs = LIMITE_ENCOLAR_MS,
  ) {}

  async encolar(entregas: readonly Entrega[]): Promise<void> {
    if (entregas.length === 0) return;
    const trabajos = entregas.map((entrega) => ({
      name: entrega.manejador,
      data: { eventoId: entrega.eventoId, manejador: entrega.manejador },
      opts: { ...this.opciones, jobId: idTrabajo(entrega) },
    }));
    await conLimite(this.cola.addBulk(trabajos), this.limiteMs);
  }

  /**
   * BullMQ ignora un id que ya existe, aunque el trabajo esté terminado o fallido: si la base dice que la
   * entrega sigue pendiente, ese trabajo viejo se borra antes de volver a encolarla. Un trabajo corrupto
   * (que BullMQ no puede leer) se borra por id; uno que no se pudo limpiar no frena al resto del lote.
   */
  async reencolar(entregas: readonly Entrega[]): Promise<void> {
    const limpiar = async (entrega: Entrega) => {
      const id = idTrabajo(entrega);
      try {
        const trabajo = await this.cola.getJob(id);
        const estado = await trabajo?.getState();
        if (trabajo && (estado === 'failed' || estado === 'completed')) await trabajo.remove();
      } catch {
        await this.cola.remove(id);
      }
    };
    await conLimite(Promise.allSettled(entregas.map(limpiar)), this.limiteMs);
    await this.encolar(entregas);
  }
}
