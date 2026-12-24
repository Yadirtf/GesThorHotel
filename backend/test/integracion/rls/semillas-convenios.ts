import { randomUUID } from 'node:crypto';
import { conectarBasePrueba } from '../base-datos-prueba';

/** Una empresa o agencia (#92), como administrador. */
export async function sembrarCompania(empresaId: string): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.companias (empresa_id, id, nit, razon_social, correo)
       VALUES ($1, $2, (800000000 + floor(random() * 99999999))::bigint::text, 'Viajes S.A.S.', 'pagos@viajes.co')`,
      [empresaId, id],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}

/** Un plan que solo se ofrece por convenio (#92), como administrador. */
export async function sembrarConvenio(empresaId: string, sedeId: string): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.planes (empresa_id, sede_id, id, nombre, descuento, no_reembolsable, convenio)
       VALUES ($1, $2, $3, $4, 10, false, true)`,
      [empresaId, sedeId, id, `Convenio ${id.slice(0, 8)}`],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}
