import { sql } from 'drizzle-orm';
import { resumirError } from '../../aplicacion/observabilidad/sanear-mensaje';
import type { ColaEventos, Entrega } from '../../aplicacion/puertos/eventos';
import type { EjecutorPlataforma } from '../base-datos/ejecutor-plataforma';
import type { Transaccion } from '../base-datos/transaccion';

interface Pendiente extends Record<string, unknown> {
  readonly id: string;
  readonly tipo: string;
}

/** Tope de espera entre intentos de publicar un evento cuando la cola no responde. */
const ESPERA_MAXIMA_S = 300;

/**
 * Lleva los eventos pendientes de la outbox a la cola: crea una entrega por manejador suscrito y encola
 * solo sus ids. Bloquea con SKIP LOCKED (varias instancias no se pisan) y marca publicado después de
 * encolar. Si cae entre encolar y confirmar, el consumidor no encuentra la entrega y reintenta, y el
 * despachador la vuelve a encolar con el mismo id: nada se pierde ni se duplica. Si la cola falla, el
 * evento espera con retroceso exponencial (1 s, 2 s, 4 s… 5 min).
 */
export class DespachadorOutbox {
  constructor(
    private readonly ejecutor: EjecutorPlataforma,
    private readonly cola: ColaEventos,
    private readonly suscritos: (tipo: string) => readonly string[],
  ) {}

  /** Publica hasta `limite` eventos y devuelve cuántos publicó. */
  async publicarPendientes(limite = 100): Promise<number> {
    return this.ejecutor.ejecutar(async (tx) => {
      const { rows } = await tx.execute<Pendiente>(sql`
        SELECT id, tipo FROM plataforma.outbox
         WHERE publicado_en IS NULL AND siguiente_intento_en <= now()
         ORDER BY registrado_en
         LIMIT ${limite}
         FOR UPDATE SKIP LOCKED`);
      if (rows.length === 0) return 0;
      const ids = rows.map((fila) => fila.id);
      const entregas: Entrega[] = rows.flatMap((fila) =>
        this.suscritos(fila.tipo).map((manejador) => ({ eventoId: fila.id, manejador })),
      );
      try {
        await crearEntregas(tx, entregas);
        await this.cola.encolar(entregas);
      } catch (error) {
        await posponer(tx, ids, error);
        return 0;
      }
      await tx.execute(sql`
        UPDATE plataforma.outbox SET publicado_en = now(), ultimo_error = NULL
         WHERE id = ANY(${sql.param(ids)}::uuid[])`);
      return rows.length;
    });
  }
}

async function crearEntregas(tx: Transaccion, entregas: readonly Entrega[]): Promise<void> {
  if (entregas.length === 0) return;
  await tx.execute(sql`
    INSERT INTO plataforma.entregas (evento_id, manejador)
    SELECT * FROM unnest(${sql.param(entregas.map((e) => e.eventoId))}::uuid[],
                         ${sql.param(entregas.map((e) => e.manejador))}::text[])
    ON CONFLICT DO NOTHING`);
}

/** La cola falló: el lote espera su próximo intento con el error resumido (sin credenciales). */
async function posponer(tx: Transaccion, ids: readonly string[], error: unknown): Promise<void> {
  const mensaje = (resumirError(error).split('\n')[0] ?? 'Error').slice(0, 500);
  await tx.execute(sql`
    UPDATE plataforma.outbox
       SET intentos_publicacion = intentos_publicacion + 1,
           siguiente_intento_en = now()
             + make_interval(secs => least(power(2, intentos_publicacion), ${ESPERA_MAXIMA_S})),
           ultimo_error = ${mensaje}
     WHERE id = ANY(${sql.param(ids)}::uuid[])`);
}
