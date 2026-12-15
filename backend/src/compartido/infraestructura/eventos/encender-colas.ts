import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { ProcesarEntrega } from '../../aplicacion/eventos/procesar-entrega';
import type { ManejadorEvento } from '../../aplicacion/puertos/eventos';
import type { ReportadorErrores } from '../../aplicacion/puertos/reportador-errores';
import type { EjecutorPlataforma } from '../base-datos/ejecutor-plataforma';
import { BuclePeriodico } from '../tareas/bucle-periodico';
import { ColaEventosBullMq, type DatosTrabajo, NOMBRE_COLA } from './cola-bullmq';
import { crearConsumidor } from './consumidor-bullmq';
import { DespachadorOutbox } from './despachador-outbox';
import { ReconciliadorOutbox } from './reconciliador-outbox';
import { RegistroEntregasPg } from './registro-entregas-pg';
import { suscripciones } from './registro-manejadores';

const LOTE = 100;

export interface DependenciasColas {
  readonly ejecutor: EjecutorPlataforma;
  readonly urlRedis: string;
  readonly manejadores: readonly ManejadorEvento[];
  readonly reportador: ReportadorErrores;
  readonly avisos: { warn(mensaje: string): void };
  /** Solo para pruebas: menos intentos para ver un abandono sin esperar horas. */
  readonly maximoIntentos?: number;
}

export interface ColasEncendidas {
  apagar(): Promise<void>;
}

/**
 * Arma y enciende las colas: despachador (cada 1 s con trabajo, hasta 15 s sin él), reconciliador (cada
 * 5 min) y consumidor. Es la composición de las piezas de eventos; ServicioColas solo decide si se encienden.
 */
export function encenderColas(dependencias: DependenciasColas): ColasEncendidas {
  const { ejecutor, urlRedis, manejadores, reportador, avisos } = dependencias;
  // Sin cola de comandos fuera de línea: si Redis no responde, encolar falla rápido y el despachador
  // pospone el evento en la outbox en vez de quedarse esperando.
  const redis = new Redis(urlRedis, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });
  redis.on('error', () => avisos.warn('Redis de la cola no responde'));
  const queue = new Queue<DatosTrabajo>(NOMBRE_COLA, { connection: redis });
  const cola = new ColaEventosBullMq(queue);

  const despachador = new DespachadorOutbox(ejecutor, cola, suscripciones(manejadores));
  const bucleDespacho = new BuclePeriodico(() => despachador.publicarPendientes(LOTE), avisos, {
    nombre: 'Despachador de la outbox',
    intervaloMs: 1_000,
    intervaloMaximoMs: 15_000,
    lote: LOTE,
  });
  const reconciliador = new ReconciliadorOutbox(ejecutor, cola);
  const bucleReconciliacion = new BuclePeriodico(
    () => reconciliador.reencolarPerdidas(LOTE),
    avisos,
    {
      nombre: 'Reconciliador de la outbox',
      intervaloMs: 300_000,
      intervaloMaximoMs: 300_000,
      lote: LOTE,
    },
  );
  const procesar = new ProcesarEntrega(
    manejadores,
    new RegistroEntregasPg(ejecutor),
    reportador,
    dependencias.maximoIntentos,
  );
  const redisConsumidor = new Redis(urlRedis, { maxRetriesPerRequest: null });
  redisConsumidor.on('error', () => undefined); // el consumidor ya avisa abajo
  const consumidor = crearConsumidor(redisConsumidor, procesar);
  consumidor.on('error', () => avisos.warn('El consumidor de eventos perdió Redis'));

  bucleDespacho.iniciar();
  bucleReconciliacion.iniciar();
  return {
    async apagar() {
      await Promise.all([bucleDespacho.detener(), bucleReconciliacion.detener()]);
      // Con Redis disponible espera los trabajos en curso; sin él no hay cómo terminarlos y esperar
      // colgaría el apagado: se fuerza, y BullMQ los reintenta al volver (los manejadores son idempotentes).
      await consumidor.close(redisConsumidor.status !== 'ready');
      await queue.close();
      redisConsumidor.disconnect();
      redis.disconnect();
    },
  };
}
