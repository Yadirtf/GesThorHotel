import { randomUUID } from 'node:crypto';
import { conectarBasePrueba } from '../base-datos-prueba';
import { IDS } from './conexion-como-app';

/** Hash Argon2id con forma válida para la restricción de la tabla; nunca se verifica en estas pruebas. */
export const HASH_DE_PRUEBA = '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA';

/** Cómo entró quien pide, cuando la prueba no trata de eso: con su contraseña y en su propio equipo. */
export const CON_CONTRASENA = {
  sesionId: 'no-importa',
  metodo: 'pwd',
  sedeDispositivo: null,
} as const;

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
      `INSERT INTO public.empresas (empresa_id, id, nit, digito_verificacion, razon_social)
       VALUES ($1, $1, $2, 0, 'Hotel A de prueba'), ($3, $3, $4, 0, 'Hotel B de prueba')
       ON CONFLICT (empresa_id) DO NOTHING`,
      [IDS.empresaA, NITS.empresaA, IDS.empresaB, NITS.empresaB],
    );
  } finally {
    await admin.pool.end();
  }
}

/** Las sedes fijas de IDS, como administrador. Idempotente. */
export async function sembrarSedes(): Promise<void> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `INSERT INTO public.sedes (empresa_id, id, nombre, ciudad)
       VALUES ($1, $2, 'Sede A1', 'Cali'), ($1, $3, 'Sede A2', 'Cali'), ($4, $5, 'Sede B1', 'Pasto')
       ON CONFLICT DO NOTHING`,
      [IDS.empresaA, IDS.sedeA1, IDS.sedeA2, IDS.empresaB, IDS.sedeB1],
    );
  } finally {
    await admin.pool.end();
  }
}

/** Un tipo de habitación nuevo en la sede, como administrador: de él cuelgan las habitaciones. */
export async function sembrarTipo(empresaId: string, sedeId: string): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.tipos_habitacion (empresa_id, sede_id, id, nombre, capacidad, camas, amenidades)
       VALUES ($1, $2, $3, $4, 2, '{"doble":1}', '{}')`,
      [empresaId, sedeId, id, `Tipo ${id.slice(0, 8)}`],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}

/** Una habitación activa con tipo propio, como administrador: de ella cuelgan las estadías. */
export async function sembrarHabitacion(empresaId: string, sedeId: string): Promise<string> {
  const tipoId = await sembrarTipo(empresaId, sedeId);
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.habitaciones (empresa_id, sede_id, id, numero, tipo_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [empresaId, sedeId, id, id.slice(0, 8).toUpperCase(), tipoId],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}

/** Una temporada nueva de una noche al azar (no se cruza con las demás), como administrador. */
export async function sembrarTemporada(empresaId: string, sedeId: string): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    const noche = nocheAlAzar();
    await admin.pool.query(
      `INSERT INTO public.temporadas (empresa_id, sede_id, id, nombre, desde, hasta)
       VALUES ($1, $2, $3, 'De prueba', $4, $4)`,
      [empresaId, sedeId, id, noche],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}

/** Un huésped nuevo, como administrador: de él cuelgan sus autorizaciones. */
export async function sembrarHuesped(empresaId: string): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.huespedes (empresa_id, id, nombres, telefono) VALUES ($1, $2, 'Ana', '+573001234567')`,
      [empresaId, id],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}

/** El contacto del hotel que cita una autorización, como administrador. */
export async function sembrarResponsable(empresaId: string, numero: number): Promise<number> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `INSERT INTO public.responsables_datos
         (empresa_id, numero, razon_social, nit, correo, telefono, definido_por)
       VALUES ($1, $2, 'Hotel de prueba', '900000001', 'datos@hotel.test', '+573001112233', $1)`,
      [empresaId, numero],
    );
    return numero;
  } finally {
    await admin.pool.end();
  }
}

let ultimaNoche = Math.floor(Math.random() * 20_000);
/** Una noche distinta cada vez, entre 2021 y 2099. */
export function nocheAlAzar(): string {
  ultimaNoche = (ultimaNoche + 1) % 28_000;
  return new Date(Date.UTC(2021, 0, 1 + ultimaNoche)).toISOString().slice(0, 10);
}

/**
 * Un miembro de la empresa con su cuenta, sembrado como administrador sin disparadores (modo réplica): las
 * reglas del registro (solo el dueño fundador, ninguna cuenta suelta) no aplican a las semillas. Devuelve
 * el id de la cuenta.
 */
export async function sembrarMiembro(
  empresaId: string,
  opciones: { correo?: string; hash?: string; esDueno?: boolean } = {},
): Promise<string> {
  const admin = conectarBasePrueba();
  const cliente = await admin.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('SET LOCAL session_replication_role = replica');
    const { rows } = await cliente.query<{ id: string }>(
      `INSERT INTO plataforma.cuentas (correo, nombre, hash) VALUES ($1, 'Persona de prueba', $2)
       RETURNING id`,
      [opciones.correo ?? `prueba-${randomUUID()}@gesthor.test`, opciones.hash ?? HASH_DE_PRUEBA],
    );
    const cuentaId = rows[0]!.id;
    await cliente.query(
      'INSERT INTO public.miembros (empresa_id, cuenta_id, es_dueno) VALUES ($1, $2, $3)',
      [empresaId, cuentaId, opciones.esDueno ?? false],
    );
    await cliente.query(
      'INSERT INTO plataforma.pertenencias (cuenta_id, empresa_id) VALUES ($1, $2)',
      [cuentaId, empresaId],
    );
    await cliente.query('COMMIT');
    return cuentaId;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
    await admin.pool.end();
  }
}

/** La política 1 de la sede, como administrador: toda reserva guarda con cuál se hizo. Idempotente. */
export async function sembrarPolitica(empresaId: string, sedeId: string): Promise<number> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `INSERT INTO public.politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, recibe_ninos, recibe_mascotas)
       VALUES ($1, $2, 1, '15:00', '12:00', true, false) ON CONFLICT DO NOTHING`,
      [empresaId, sedeId],
    );
    return 1;
  } finally {
    await admin.pool.end();
  }
}

/** Una reserva sin estadía ni noches, como administrador: de ella cuelgan las dos. */
export async function sembrarReserva(empresaId: string, sedeId: string): Promise<string> {
  const politica = await sembrarPolitica(empresaId, sedeId);
  const tipoId = await sembrarTipo(empresaId, sedeId);
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    await admin.pool.query(
      `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
       VALUES ($1, $2, $3, 1000000 + floor(random() * 1e9)::int, $4, 2, $5)`,
      [empresaId, sedeId, id, tipoId, politica],
    );
    return id;
  } finally {
    await admin.pool.end();
  }
}

/** Deja sin cargas de habitaciones pendientes a la sede (#78). */
export async function cerrarImportaciones(empresaId: string, sedeId: string): Promise<void> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `UPDATE public.importaciones_habitaciones SET estado = 'lista', creadas = 1, filas = NULL
        WHERE empresa_id = $1 AND sede_id = $2 AND estado = 'pendiente'`,
      [empresaId, sedeId],
    );
  } finally {
    await admin.pool.end();
  }
}
