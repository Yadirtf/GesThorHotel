import { randomUUID } from 'node:crypto';
import { conectarBasePrueba } from '../base-datos-prueba';
import { IDS } from './conexion-como-app';

/** Hash Argon2id con forma válida para la restricción de la tabla; nunca se verifica en estas pruebas. */
export const HASH_DE_PRUEBA = '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA';

/** NIT de prueba por empresa fija (ver IDS). Reservados con el disparador, como en el registro real. */
export const NITS = { empresaA: '900000001', empresaB: '900000002' } as const;

/**
 * Crea como administrador (sin RLS) las empresas A y B de IDS, de las que cuelgan sedes y miembros por
 * clave foránea. Idempotente: varias pruebas la llaman.
 */
export async function sembrarEmpresas(): Promise<void> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `INSERT INTO public.empresas (empresa_id, nit, digito_verificacion, razon_social)
       VALUES ($1, $2, 0, 'Hotel A de prueba'), ($3, $4, 0, 'Hotel B de prueba')
       ON CONFLICT (empresa_id) DO NOTHING`,
      [IDS.empresaA, NITS.empresaA, IDS.empresaB, NITS.empresaB],
    );
  } finally {
    await admin.pool.end();
  }
}

/** Una cuenta nueva con correo único, creada como administrador. Devuelve su id. */
export async function crearCuentaDePrueba(): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    const { rows } = await admin.pool.query<{ id: string }>(
      `INSERT INTO plataforma.cuentas (correo, nombre, hash) VALUES ($1, 'Persona de prueba', $2)
       RETURNING id`,
      [`prueba-${randomUUID()}@gesthor.test`, HASH_DE_PRUEBA],
    );
    return rows[0]!.id;
  } finally {
    await admin.pool.end();
  }
}
