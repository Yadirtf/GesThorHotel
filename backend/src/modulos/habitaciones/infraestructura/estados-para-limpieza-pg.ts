import { sql } from 'drizzle-orm';
import { recibir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type {
  EstadosParaLimpieza,
  HabitacionDeHoy,
} from '../aplicacion/puertos/estados-para-limpieza';
import { ESTADO_INICIAL, type EstadoDelDia } from '../dominio/estado-del-dia';
import type { Piso } from '../dominio/inventario';
import { ordenNatural } from '../dominio/numero-habitacion';

type Activa = Pick<HabitacionDeHoy, 'habitacionId' | 'numero' | 'pisoId'>;

export const estadosParaLimpiezaPg: EstadosParaLimpieza = {
  async tablero(abierta) {
    const tx = recibir(abierta);
    const pisos = await tx.execute<{ [K in keyof Piso]: Piso[K] }>(
      sql`SELECT id AS "pisoId", nombre FROM pisos WHERE ${EN_SEDE}`,
    );
    const activas = await tx.execute<{ [K in keyof Activa]: Activa[K] }>(sql`
      SELECT id AS "habitacionId", numero, piso_id AS "pisoId" FROM habitaciones
       WHERE ${EN_SEDE} AND estado = 'activa'`);
    return {
      pisos: pisos.rows.sort((a, b) => ordenNatural(a.nombre, b.nombre)),
      habitaciones: await conEstado(
        tx,
        activas.rows.sort((a, b) => ordenNatural(a.numero, b.numero)),
      ),
    };
  },

  async retener(abierta, ids) {
    const tx = recibir(abierta);
    // Siempre en el mismo orden: dos que retienen varias no se esperan una a la otra.
    const { rows } = await tx.execute<{ [K in keyof Activa]: Activa[K] }>(sql`
      SELECT id AS "habitacionId", numero, piso_id AS "pisoId" FROM habitaciones
       WHERE ${EN_SEDE} AND estado = 'activa' AND id = ANY (${arreglo(ids)}) ORDER BY id FOR NO KEY UPDATE`);
    // Después del candado y en otra sentencia: así ve lo que confirmó quien lo tenía.
    return conEstado(tx, rows, ids);
  },

  async guardar(abierta, ids, estado, cambioId) {
    if (ids.length === 0) return;
    await recibir(abierta).execute(sql`
      INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado, cambio_id)
      SELECT ${LLAVE_SEDE}, id, ${estado}, coalesce(${cambioId ?? null}::uuid, gen_random_uuid())
        FROM unnest(${arreglo(ids)}) AS id
      ON CONFLICT ON CONSTRAINT estados_habitacion_pkey
      DO UPDATE SET estado = excluded.estado, cambio_id = excluded.cambio_id`);
  },
};

const arreglo = (ids: readonly string[]) => sql`${`{${ids.join(',')}}`}::uuid[]`;

async function conEstado(
  tx: Transaccion,
  habitaciones: readonly Activa[],
  ids?: readonly string[],
): Promise<readonly HabitacionDeHoy[]> {
  const { rows } = await tx.execute<{
    habitacionId: string;
    estado: EstadoDelDia;
    marcadaEn: string | null;
    cambioId: string;
  }>(sql`
    SELECT habitacion_id AS "habitacionId", estado, cambio_id AS "cambioId",
           to_char(marcada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "marcadaEn"
      FROM estados_habitacion
     WHERE ${EN_SEDE} ${ids ? sql`AND habitacion_id = ANY (${arreglo(ids)})` : sql``}`);
  const porId = new Map(rows.map((e) => [e.habitacionId, e]));
  return habitaciones.map((h) => {
    const marca = porId.get(h.habitacionId);
    return {
      ...h,
      estado: marca?.estado ?? ESTADO_INICIAL,
      marcadaEn: marca?.marcadaEn ? new Date(marca.marcadaEn) : null,
      cambioId: marca?.cambioId ?? null,
    };
  });
}
