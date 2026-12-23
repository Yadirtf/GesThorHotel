import { sql } from 'drizzle-orm';
import { EN_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { PlanoSede } from '../aplicacion/puertos/habitaciones-vendibles';
import { ESTADO_INICIAL, type EstadoDelDia } from '../dominio/estado-del-dia';
import type { EstadoHabitacion } from '../dominio/inventario';
import { ordenNatural } from '../dominio/numero-habitacion';

interface FilaPlano extends Record<string, unknown> {
  readonly pisos: PlanoSede['pisos'];
  readonly tipos: PlanoSede['tipos'];
  readonly habitaciones: readonly (Omit<PlanoSede['habitaciones'][number], 'estado'> & {
    readonly inventario: EstadoHabitacion;
  })[];
  readonly estados: Readonly<Record<string, EstadoDelDia>>;
}

/** En una sentencia y sin LEFT JOIN, por lo mismo que el tablero (#81). */
const PLANO = sql`
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object('pisoId', id, 'nombre', nombre)), '[]')
       FROM pisos WHERE ${EN_SEDE}) AS pisos,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('tipoId', id, 'nombre', nombre, 'capacidad', capacidad)), '[]')
       FROM tipos_habitacion WHERE ${EN_SEDE}) AS tipos,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('habitacionId', id, 'numero', numero, 'pisoId', piso_id,
              'tipoId', tipo_id, 'inventario', estado)), '[]')
       FROM habitaciones WHERE ${EN_SEDE}) AS habitaciones,
    (SELECT coalesce(jsonb_object_agg(habitacion_id, estado), '{}')
       FROM estados_habitacion WHERE ${EN_SEDE}) AS estados`;

export async function leerPlano(tx: Transaccion): Promise<PlanoSede> {
  const { rows } = await tx.execute<FilaPlano>(PLANO);
  const [fila] = rows;
  if (!fila) throw new Error('El plano no devolvió su fila');
  const { pisos, tipos, habitaciones, estados } = fila;
  return {
    pisos: [...pisos].sort((a, b) => ordenNatural(a.nombre, b.nombre)),
    tipos: [...tipos].sort((a, b) => ordenNatural(a.nombre, b.nombre)),
    habitaciones: habitaciones
      .map(({ inventario, ...h }) => ({
        ...h,
        estado: inventario === 'activa' ? (estados[h.habitacionId] ?? ESTADO_INICIAL) : null,
      }))
      .sort((a, b) => ordenNatural(a.numero, b.numero)),
  };
}
