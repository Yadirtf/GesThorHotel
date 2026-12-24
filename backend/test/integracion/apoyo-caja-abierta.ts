import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { s } from './apoyo-habitaciones';

/** Sin caja abierta no se anota dinero (#97). Para probar lo demás basta con que esté abierta. */
export const conCajaAbierta = ({ empresaId, cuentaId, acceso }: Solicitante): Promise<unknown> =>
  s.admin.pool.query(
    `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, base)
     VALUES ($1, $2, gen_random_uuid(), $3, 0) ON CONFLICT DO NOTHING`,
    [empresaId, acceso.sedeActivaId, cuentaId],
  );
