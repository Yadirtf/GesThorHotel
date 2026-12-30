import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { ofertaSembrada } from '../integracion/rls/semillas-cobros';
import { ESENCIAL } from '../unitarias/oferta-en-memoria';
import { consultar } from './apoyo-habitaciones';

/** Hoteles y planes de mentira para los ataques a la lista de clientes (#112). Quien siembra, limpia. */
const PREFIJO = 'Hotel Sembrado ';
/** Hoteles sintéticos, como superusuario; el disparador del registro anota su NIT. Los más nuevos de la lista. */
export async function sembrarClientes(cuantos: number): Promise<string[]> {
  const filas = await consultar<{ empresa_id: string }>(
    `INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
     SELECT e, e, (7000000000 + floor(random() * 1e9)::bigint * 2 + g % 2)::text, 0, $2 || e
       FROM (SELECT gen_random_uuid() AS e, g FROM generate_series(1, $1::int) g) x
     ON CONFLICT DO NOTHING RETURNING empresa_id`,
    [cuantos, PREFIJO],
  );
  return filas.map((f) => f.empresa_id);
}

/** Los pone de primeros en la lista: otros archivos registran hoteles y los sacarían de la primera página. */
export async function ponerPrimeros(hoteles: readonly { empresaId: string }[]): Promise<void> {
  await consultar(
    'UPDATE plataforma.nits_registrados SET registrado_en = now() WHERE empresa_id = ANY($1::uuid[])',
    [hoteles.map((h) => h.empresaId)],
  );
}

/** Varias sentencias como superusuario, sin disparadores ni claves foráneas. */
async function enReplica(sql: string): Promise<void> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(`BEGIN; SET LOCAL session_replication_role = replica; ${sql}; COMMIT`);
  } finally {
    await admin.pool.end();
  }
}

/** Borra lo sembrado aquí: los demás archivos cuentan hoteles. */
export async function limpiarClientes(): Promise<void> {
  const suyas = `IN (SELECT empresa_id FROM empresas WHERE razon_social LIKE '${PREFIJO}%')`;
  await enReplica(
    `DELETE FROM movimientos_derecho WHERE empresa_id ${suyas};
     DELETE FROM sedes WHERE empresa_id ${suyas};
     DELETE FROM plataforma.nits_registrados WHERE empresa_id ${suyas};
     DELETE FROM empresas WHERE razon_social LIKE '${PREFIJO}%'`,
  );
}

/** Un plan pagado y vigente para cada hotel, a mano y sin su pago: los disparadores no lo dejarían. */
export async function sembrarPlan(hoteles: readonly string[]): Promise<void> {
  const oferta = await ofertaSembrada();
  const admin = conectarBasePrueba();
  const cliente = await admin.pool.connect();
  try {
    await cliente.query('BEGIN; SET LOCAL session_replication_role = replica');
    await cliente.query(
      `INSERT INTO ordenes_plan (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva,
                                 estado, vigente_desde, vigente_hasta)
       SELECT h, gen_random_uuid(), $2, $3, '2026-12-14', 120000, 22800, 'pagada', current_date - 5, current_date + 20
         FROM unnest($1::uuid[]) h`,
      [hoteles, oferta, ESENCIAL.planId],
    );
    await cliente.query('COMMIT');
  } finally {
    cliente.release();
    await admin.pool.end();
  }
}
/** Quita los planes de sembrarPlan; un cobro no se borra ni así, y su disparador solo se apaga en esta transacción. */
export async function limpiarPlanes(): Promise<void> {
  await enReplica(`ALTER TABLE ordenes_plan DISABLE TRIGGER cobro_inmutable;
     DELETE FROM ordenes_plan WHERE oferta_numero = ${await ofertaSembrada()};
     ALTER TABLE ordenes_plan ENABLE ALWAYS TRIGGER cobro_inmutable`);
}
