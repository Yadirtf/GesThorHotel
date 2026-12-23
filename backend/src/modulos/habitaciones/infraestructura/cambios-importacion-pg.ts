import { createHash } from 'node:crypto';
import { type SQL, sql } from 'drizzle-orm';
import {
  type Choques,
  traducirChoques,
} from '../../../compartido/infraestructura/base-datos/choques';
import { EN_SEDE, LLAVE_SEDE } from '../../../compartido/infraestructura/base-datos/sede-activa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import type { CambiosImportacion } from '../aplicacion/puertos/importaciones';
import type { CodigoErrorImportacion, Fallo } from '../dominio/errores-importacion';
import type { FilaImportada, Importacion } from '../dominio/importacion';
import { cambiosEn } from './cambios-inventario-pg';

/** El id lo pone la app: uno que ya usó otra sede de la empresa choca aquí. */
const CHOQUES: Choques<CodigoErrorImportacion> = {
  importaciones_habitaciones_pkey: 'importacion.id_en_uso',
  importaciones_habitaciones_una_pendiente: 'importacion.en_curso',
};

type FilaImportacion = {
  id: string;
  estado: Importacion['estado'];
  cuantas: number;
  creadas: number | null;
  fallos: readonly Fallo[] | null;
  creada_en: Date | string;
};
const COLUMNAS = sql`id, estado, cuantas, creadas, fallos, creada_en`;

const aImportacion = (f: FilaImportacion): Importacion => ({
  importacionId: f.id,
  estado: f.estado,
  cuantas: f.cuantas,
  creadas: f.creadas,
  fallos: f.fallos ?? [],
  creadaEn: new Date(f.creada_en),
});

/** La primera de la sede activa que cumpla; RLS deja leer todas las sedes de la persona (ADR-0005 §4). */
export async function leerUna(tx: Transaccion, condicion: SQL): Promise<Importacion | null> {
  const { rows } = await tx.execute<FilaImportacion>(
    sql`SELECT ${COLUMNAS} FROM importaciones_habitaciones WHERE ${EN_SEDE} AND ${condicion}
         ORDER BY creada_en DESC LIMIT 1`,
  );
  return rows[0] ? aImportacion(rows[0]) : null;
}

/** Con el orden de los campos fijo: el mismo archivo da siempre la misma huella. */
const huellaDe = (filas: readonly FilaImportada[]): string =>
  createHash('sha256')
    .update(JSON.stringify(filas.map(({ numero, tipo, piso }) => [numero, tipo, piso])))
    .digest('hex');

/** Escrituras de una carga de habitaciones (#78), en la transacción que tiene bloqueado el inventario. */
export function cambiosDeImportacionEn(tx: Transaccion): CambiosImportacion {
  const inventario = cambiosEn(tx);
  return {
    crearPisos: (pisos) => inventario.crearPisos(pisos),
    crearHabitaciones: (habitaciones) => inventario.crearHabitaciones(habitaciones),
    registrar: (evento) => inventario.registrar(evento),
    async buscar(importacionId, filas) {
      const importacion = await leerUna(tx, sql`id = ${importacionId}`);
      if (!importacion) return null;
      const { rows } = await tx.execute<{ iguales: boolean }>(
        sql`SELECT huella = ${huellaDe(filas)} AS iguales FROM importaciones_habitaciones
             WHERE ${EN_SEDE} AND id = ${importacionId}`,
      );
      return { importacion, mismasFilas: rows[0]?.iguales === true };
    },
    pendiente: () => leerUna(tx, sql`estado = 'pendiente'`),
    async guardar({ importacionId, creadaEn }, filas) {
      await traducirChoques(
        tx.execute(sql`
          INSERT INTO importaciones_habitaciones (empresa_id, sede_id, id, cuantas, huella, filas, creada_en)
          VALUES (${LLAVE_SEDE}, ${importacionId}, ${filas.length}, ${huellaDe(filas)},
                  ${JSON.stringify(filas)}::jsonb, ${creadaEn.toISOString()}::timestamptz)`),
        CHOQUES,
      );
    },
    async porProcesar(importacionId) {
      const { rows } = await tx.execute<{
        filas: readonly FilaImportada[];
        creada_en: Date | string;
      }>(sql`SELECT filas, creada_en FROM importaciones_habitaciones
              WHERE ${EN_SEDE} AND id = ${importacionId} AND estado = 'pendiente'`);
      return rows[0] ? { filas: rows[0].filas, creadaEn: new Date(rows[0].creada_en) } : null;
    },
    async terminar(importacionId, resultado) {
      const cambio =
        'creadas' in resultado
          ? sql`estado = 'lista', creadas = ${resultado.creadas}`
          : sql`estado = 'fallida', fallos = ${JSON.stringify(resultado.fallos)}::jsonb`;
      const { rowCount } = await tx.execute(
        sql`UPDATE importaciones_habitaciones SET ${cambio}, filas = NULL
             WHERE ${EN_SEDE} AND id = ${importacionId} AND estado = 'pendiente'`,
      );
      if (rowCount !== 1) throw new Error('La carga ya no estaba pendiente');
    },
    async retirarViejas(antesDe) {
      await tx.execute(
        sql`DELETE FROM importaciones_habitaciones
             WHERE ${EN_SEDE} AND estado <> 'pendiente' AND creada_en < ${antesDe.toISOString()}::timestamptz`,
      );
    },
  };
}
