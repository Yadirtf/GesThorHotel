import { randomInt, randomUUID } from 'node:crypto';
import { filas } from './apoyo-huespedes';

/** Una empresa o agencia (#92) puesta directo en la base. */
export const crearCompania = async (empresaId: string, razonSocial: string, archivada = false) => {
  const id = randomUUID();
  await filas(
    `INSERT INTO companias (empresa_id, id, nit, razon_social, correo, archivada)
     VALUES ($1, $2, $3, $4, 'pagos@andinos.com', $5)`,
    [empresaId, id, String(randomInt(100_000_000, 999_999_999)), razonSocial, archivada],
  );
  return id;
};
