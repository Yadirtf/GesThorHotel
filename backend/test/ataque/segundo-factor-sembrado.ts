import { randomBytes } from 'node:crypto';
import type { ConexionBaseDatos } from '../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { pasoDe } from '../../src/modulos/identidad/dominio/segundo-factor';
import { CifradorAesGcm } from '../../src/modulos/identidad/infraestructura/cifrador-aes-gcm';
import { codigoTotp } from '../../src/modulos/identidad/infraestructura/totp-node';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';

/**
 * Deja la app del teléfono ya conectada (#62) a una cuenta sembrada, cifrando con la misma llave que recibe
 * la API del entorno. Devuelve el secreto en hexadecimal para que las pruebas calculen el código como el
 * teléfono. La inscripción real por HTTP la atacan sus propias pruebas.
 */
export async function conectarApp(
  admin: ConexionBaseDatos,
  llave: string,
  miembroId: string,
): Promise<string> {
  const secreto = randomBytes(20);
  const { rows } = await admin.pool.query<{ cuenta_id: string }>(
    'SELECT cuenta_id FROM miembros WHERE id = $1',
    [miembroId],
  );
  const cuentaId = rows[0]!.cuenta_id;
  const { cifrado, llave: huella } = new CifradorAesGcm([llave]).cifrar(secreto, cuentaId);
  await admin.pool.query(
    `INSERT INTO plataforma.segundos_factores (cuenta_id, secreto_cifrado, llave, activado_en, ultimo_paso)
     VALUES ($1, $2, $3, now(), 0)`,
    [cuentaId, cifrado, huella],
  );
  return secreto.toString('hex');
}

/**
 * El código vigente de la cuenta. Antes olvida el último paso usado y los fallos, porque las pruebas entran
 * varias veces en los mismos 30 s y la API (con razón) no acepta el mismo código dos veces.
 */
export async function codigoVigente(miembroId: string, secretoHex: string): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `UPDATE plataforma.segundos_factores sf SET ultimo_paso = 0, fallos = 0, bloqueado_hasta = NULL
         FROM miembros m WHERE m.id = $1 AND sf.cuenta_id = m.cuenta_id`,
      [miembroId],
    );
  } finally {
    await admin.pool.end();
  }
  return codigoTotp(Buffer.from(secretoHex, 'hex'), pasoDe(new Date()));
}
