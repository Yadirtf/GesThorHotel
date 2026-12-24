import { randomUUID } from 'node:crypto';
import { conectarBasePrueba } from '../base-datos-prueba';

/** Un grupo sin reservas en la sede, como administrador (#93). */
export async function sembrarGrupo(empresaId: string, sedeId: string): Promise<string> {
  const id = randomUUID();
  await comoAdmin(
    'INSERT INTO public.grupos (empresa_id, sede_id, id, numero) VALUES ($1, $2, $3, $4)',
    [empresaId, sedeId, id, 1_000_000 + Math.floor(Math.random() * 1e9)],
  );
  return id;
}

/** Un bloqueo vivo y sin habitaciones, para un grupo nuevo. */
export async function sembrarBloqueo(empresaId: string, sedeId: string): Promise<string> {
  const id = randomUUID();
  await comoAdmin(
    `INSERT INTO public.bloqueos (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta)
     VALUES ($1, $2, $3, $4, '2099-01-10', '2099-01-12', '2099-01-09')`,
    [empresaId, sedeId, id, await sembrarGrupo(empresaId, sedeId)],
  );
  return id;
}

async function comoAdmin(sql: string, valores: readonly unknown[]): Promise<void> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(sql, [...valores]);
  } finally {
    await admin.pool.end();
  }
}
