import { sql } from 'drizzle-orm';
import type {
  Entrega,
  EstadoEntrega,
  Reclamo,
  RegistroEntregas,
} from '../../aplicacion/puertos/eventos';
import type { EjecutorPlataforma } from '../base-datos/ejecutor-plataforma';
import type { Transaccion } from '../base-datos/transaccion';
import { aEvento, type FilaOutbox } from './fila-outbox';

/** Lo que dura el reclamo de una entrega: un manejador que tarde más puede ejecutarse dos veces. */
const MINUTOS_RECLAMO = 10;

interface FilaReclamada extends FilaOutbox {
  readonly intento: number;
  readonly reclamo_id: string;
}

const donde = (e: Entrega) => sql`evento_id = ${e.eventoId} AND manejador = ${e.manejador}`;
const pendiente = sql`procesada_en IS NULL AND abandonada_en IS NULL`;
const suyo = (r: Reclamo) => sql`reclamo_id = ${r.reclamo}::uuid`;
const libre = sql`(en_curso_hasta IS NULL OR en_curso_hasta < now())`;

/** Entregas en plataforma.entregas e intentos en plataforma.intentos_evento (rol gesthor_worker). */
export class RegistroEntregasPg implements RegistroEntregas {
  constructor(private readonly ejecutor: EjecutorPlataforma) {}

  reclamar(entrega: Entrega): Promise<EstadoEntrega> {
    return this.ejecutor.ejecutar(async (tx) => {
      const { rows } = await tx.execute<FilaReclamada>(sql`
        WITH reclamo AS (
          UPDATE plataforma.entregas
             SET en_curso_hasta = now() + make_interval(mins => ${MINUTOS_RECLAMO}),
                 reclamo_id = gen_random_uuid()
           WHERE ${donde(entrega)} AND ${pendiente} AND ${libre}
          RETURNING evento_id, manejador, reclamo_id)
        SELECT o.id, o.empresa_id, o.sede_id, o.usuario_id, o.tipo, o.version, o.carga, o.ocurrido_en,
               r.reclamo_id,
               (SELECT count(*)::int + 1 FROM plataforma.intentos_evento i
                 WHERE i.evento_id = r.evento_id AND i.manejador = r.manejador) AS intento
          FROM reclamo r JOIN plataforma.outbox o ON o.id = r.evento_id`);
      const fila = rows[0];
      if (!fila) return estadoSinReclamo(tx, entrega);
      return {
        estado: 'reclamada',
        evento: aEvento(fila),
        intento: fila.intento,
        reclamo: fila.reclamo_id,
      };
    });
  }

  marcarProcesada(entrega: Entrega, reclamo: Reclamo): Promise<void> {
    return this.cerrar(entrega, reclamo, 'exito', null);
  }

  anotarFallo(entrega: Entrega, reclamo: Reclamo, error: string): Promise<void> {
    return this.cerrar(entrega, reclamo, 'fallo', error);
  }

  abandonar(entrega: Entrega, error: string, reclamo?: Reclamo): Promise<void> {
    return this.ejecutor.ejecutar(async (tx) => {
      const { rows } = await tx.execute<{ intento: number }>(sql`
        UPDATE plataforma.entregas SET abandonada_en = now(), en_curso_hasta = NULL, reclamo_id = NULL
         WHERE ${donde(entrega)} AND ${pendiente} AND ${reclamo ? suyo(reclamo) : libre}
        RETURNING (SELECT count(*)::int + 1 FROM plataforma.intentos_evento i
                    WHERE i.evento_id = ${entrega.eventoId} AND i.manejador = ${entrega.manejador}) AS intento`);
      const fila = rows[0];
      if (fila) await anotar(tx, entrega, reclamo?.intento ?? fila.intento, 'abandonado', error);
    });
  }

  /** Cierra (éxito) o libera (fallo) la entrega y anota el intento, solo si el reclamo sigue siendo suyo. */
  private cerrar(
    entrega: Entrega,
    reclamo: Reclamo,
    resultado: 'exito' | 'fallo',
    error: string | null,
  ): Promise<void> {
    return this.ejecutor.ejecutar(async (tx) => {
      const { rows } = await tx.execute(sql`
        UPDATE plataforma.entregas
           SET en_curso_hasta = NULL, reclamo_id = NULL,
               procesada_en = ${resultado === 'exito' ? sql`now()` : sql`NULL`}
         WHERE ${donde(entrega)} AND ${pendiente} AND ${suyo(reclamo)}
        RETURNING 1`);
      if (rows.length > 0) await anotar(tx, entrega, reclamo.intento, resultado, error);
    });
  }
}

async function estadoSinReclamo(tx: Transaccion, entrega: Entrega): Promise<EstadoEntrega> {
  const { rows } = await tx.execute<{ terminada: boolean }>(sql`
    SELECT NOT (${pendiente}) AS terminada FROM plataforma.entregas WHERE ${donde(entrega)}`);
  const fila = rows[0];
  if (!fila) return { estado: 'sin-confirmar' };
  return fila.terminada ? { estado: 'terminada' } : { estado: 'ocupada' };
}

async function anotar(
  tx: Transaccion,
  entrega: Entrega,
  intento: number,
  resultado: 'exito' | 'fallo' | 'abandonado',
  error: string | null,
): Promise<void> {
  await tx.execute(sql`
    INSERT INTO plataforma.intentos_evento (evento_id, manejador, intento, resultado, error)
    VALUES (${entrega.eventoId}, ${entrega.manejador}, ${intento}, ${resultado}, ${error?.slice(0, 500) ?? null})`);
}
