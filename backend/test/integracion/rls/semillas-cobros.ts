import { randomUUID } from 'node:crypto';
import { ESENCIAL } from '../../unitarias/oferta-en-memoria';
import { conectarBasePrueba } from '../base-datos-prueba';
import { HASH_DE_PRUEBA } from './semillas';

/** Publica como administrador una oferta con solo el plan Esencial y devuelve su número. */
export async function sembrarOferta(): Promise<number> {
  const admin = conectarBasePrueba();
  const cliente = await admin.pool.connect();
  try {
    // En una transacción: la base solo acepta planes mientras se publica la oferta.
    await cliente.query('BEGIN');
    // La cuenta que publica no es de ningún hotel: sin esto la base exige que lo sea.
    await cliente.query('SET LOCAL session_replication_role = replica');
    const { rows } = await cliente.query<{ numero: number }>(
      `WITH cuenta AS (
         INSERT INTO plataforma.cuentas (correo, nombre, hash) VALUES ($1, 'Publica de prueba', $2) RETURNING id)
       INSERT INTO plataforma.ofertas (numero, revision, publicada_en, publicada_por)
       SELECT max(o.numero) + 1, 1000000 + max(o.numero), now(), (SELECT id FROM cuenta)
         FROM plataforma.ofertas o RETURNING numero`,
      [`${randomUUID()}@oferta.test`, HASH_DE_PRUEBA],
    );
    const { numero } = rows[0]!;
    await cliente.query(
      `INSERT INTO plataforma.oferta_planes
         (numero, plan_id, orden, nombre, frase, precio_habitacion, minimo_sede, modulos, recomendado)
       VALUES ($1, $2, 1, $3, $4, $5, $6, '{}', true)`,
      [
        numero,
        ESENCIAL.planId,
        ESENCIAL.nombre,
        ESENCIAL.frase,
        ESENCIAL.precioHabitacion,
        ESENCIAL.minimoSede,
      ],
    );
    await cliente.query('COMMIT');
    return numero;
  } finally {
    cliente.release();
    await admin.pool.end();
  }
}

export async function sembrarOrden(empresaId: string): Promise<string> {
  const oferta = await ofertaSembrada();
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.ordenes_plan (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva)
       VALUES ($1, $2, $3, $4, '2026-12-14', 120000, 22800)`,
      [empresaId, id, oferta, ESENCIAL.planId],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}

let sembrada: Promise<number> | undefined;
/** Una por archivo de pruebas: publicar otra por cada fila no aporta nada. */
export const ofertaSembrada = (): Promise<number> => (sembrada ??= sembrarOferta());
