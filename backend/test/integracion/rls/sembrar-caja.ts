import { randomUUID } from 'node:crypto';
import { conectarBasePrueba } from '../base-datos-prueba';
import { sembrarMiembro } from './semillas';

/** La caja abierta de alguien nuevo del equipo, como administrador: cada quien tiene una sola abierta por sede. */
export async function sembrarCaja(empresaId: string, sedeId: string): Promise<string> {
  const cuentaId = await sembrarMiembro(empresaId);
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.turnos_caja (empresa_id, sede_id, id, abierto_por, base)
       VALUES ($1, $2, $3, $4, 5000)`,
      [empresaId, sedeId, id, cuentaId],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}
