import { sql } from 'drizzle-orm';
import type { ColaEventos, Entrega } from '../../aplicacion/puertos/eventos';
import type { EjecutorPlataforma } from '../base-datos/ejecutor-plataforma';

interface FilaEntrega extends Record<string, unknown> {
  readonly evento_id: string;
  readonly manejador: string;
}

/** Una entrega encolada hace más de esto sin terminar puede haberse perdido en la cola. */
const MINUTOS_SIN_TERMINAR = 15;

/**
 * Red de seguridad si Redis pierde trabajos (un reinicio sin persistencia, por ejemplo): vuelve a encolar
 * las entregas pendientes más viejas y les corre la marca de tiempo, así cada vuelta revisa otras. Si la cola
 * aún tiene el trabajo en espera, encolarlo de nuevo no hace nada; si lo tiene fallido o terminado pero la
 * base dice que sigue pendiente, lo borra y lo vuelve a crear. Las
 * entregas solo existen para los manejadores suscritos al publicarse: uno nuevo no recibe eventos viejos.
 */
export class ReconciliadorOutbox {
  constructor(
    private readonly ejecutor: EjecutorPlataforma,
    private readonly cola: ColaEventos,
  ) {}

  /** Devuelve cuántas entregas volvió a encolar. */
  async reencolarPerdidas(limite = 100): Promise<number> {
    return this.ejecutor.ejecutar(async (tx) => {
      const { rows } = await tx.execute<FilaEntrega>(sql`
        SELECT evento_id, manejador FROM plataforma.entregas
         WHERE procesada_en IS NULL AND abandonada_en IS NULL
           AND encolada_en < now() - make_interval(mins => ${MINUTOS_SIN_TERMINAR})
         ORDER BY encolada_en
         LIMIT ${limite}
         FOR UPDATE SKIP LOCKED`);
      if (rows.length === 0) return 0;
      const entregas: Entrega[] = rows.map((f) => ({
        eventoId: f.evento_id,
        manejador: f.manejador,
      }));
      await this.cola.reencolar(entregas);
      await tx.execute(sql`
        UPDATE plataforma.entregas SET encolada_en = now()
         WHERE (evento_id, manejador) IN (
           SELECT * FROM unnest(${sql.param(entregas.map((e) => e.eventoId))}::uuid[],
                                ${sql.param(entregas.map((e) => e.manejador))}::text[]))`);
      return rows.length;
    });
  }
}
