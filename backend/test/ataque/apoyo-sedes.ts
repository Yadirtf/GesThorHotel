import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import type { Llamar } from './apoyo-invitaciones';
import { entrarComo, ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a sedes (#63): crear sedes de prueba y dejar los hoteles como los sembró el entorno. */
export const SEDES = '/api/v1/sedes';

type Quien = 'dueno' | 'administrador' | 'recepcion';
type Hotel = 'hotelA' | 'hotelB';
const tokens = new Map<string, Promise<string>>();

/**
 * Entra una sola vez por persona en cada archivo y reutiliza el token. Cada archivo de ataque empieza a contar
 * IPs desde 127.0.0.3 y entrar admite 10 por minuto e IP: si estas pruebas entraran en cada caso, agotarían el
 * cupo de las IPs que usan los demás archivos en el mismo minuto.
 */
export function tokenDe(quien: Quien, hotel: Hotel = 'hotelA'): Promise<string> {
  const clave = `${hotel}/${quien}`;
  let token = tokens.get(clave);
  if (!token) {
    token = entrarComo(hotel, ipNueva(), quien).then((r) => r.token);
    tokens.set(clave, token);
  }
  return token;
}

/** Llama con el token de quien se indica y la sede elegida (por defecto, la primera de su hotel). */
export async function como(quien: Quien, hotel: Hotel = 'hotelA', sede?: string): Promise<Llamar> {
  const desde = ipNueva();
  const cabeceras = {
    Authorization: `Bearer ${await tokenDe(quien, hotel)}`,
    'X-Gesthor-Sede': sede ?? inject('entorno')[hotel].sedeId,
  };
  return (metodo, ruta, cuerpo) => pedir(metodo, ruta, { cuerpo, cabeceras, desde });
}

/** Crea una sede con id y nombre nuevos (falla la prueba si no da 201) y devuelve su id. */
export async function sedeNueva(dueno: Llamar, nombre = `Sede ${randomUUID().slice(0, 8)}`) {
  const sedeId = randomUUID();
  const r = await dueno('POST', SEDES, { sedeId, nombre, municipioCodigo: '05001' });
  if (r.estado !== 201) throw new Error(`No se pudo crear la sede: ${r.estado} ${r.texto}`);
  return sedeId;
}

/** Lee el estado de una sede directo en la base, como superusuario (sin RLS). */
export async function estadoEnBase(sedeId: string): Promise<string | undefined> {
  const admin = conectarBasePrueba();
  try {
    const { rows } = await admin.pool.query<{ estado: string }>(
      'SELECT estado FROM sedes WHERE id = $1',
      [sedeId],
    );
    return rows[0]?.estado;
  } finally {
    await admin.pool.end();
  }
}

/** Cuántas filas de sedes tienen ese id en toda la base (cualquier empresa). */
export async function filasConId(sedeId: string): Promise<{ empresa_id: string }[]> {
  const admin = conectarBasePrueba();
  try {
    return (
      await admin.pool.query<{ empresa_id: string }>('SELECT empresa_id FROM sedes WHERE id = $1', [
        sedeId,
      ])
    ).rows;
  } finally {
    await admin.pool.end();
  }
}

/** Siembra sedes directo en la base hasta que el hotel tenga `cuantas` (para probar el tope sin 50 llamadas). */
export async function llenarHasta(empresaId: string, cuantas: number): Promise<void> {
  const admin = conectarBasePrueba();
  try {
    await admin.pool.query(
      `INSERT INTO sedes (empresa_id, nombre, ciudad)
       SELECT $1, 'Relleno ' || g || ' ' || gen_random_uuid(), 'Medellín'
         FROM generate_series(1, greatest(0, $2 - (SELECT count(*) FROM sedes WHERE empresa_id = $1))) g`,
      [empresaId, cuantas],
    );
  } finally {
    await admin.pool.end();
  }
}

/**
 * Deja los dos hoteles como los sembró el entorno: sus dos sedes activas, sin invitaciones pendientes, sin
 * inventario y sin las sedes que crearon estas pruebas, para no contaminar los demás archivos de ataque (corren en serie sobre los mismos hoteles).
 */
export async function restaurarHoteles(): Promise<void> {
  const { hotelA, hotelB } = inject('entorno');
  const empresas = [hotelA.empresaId, hotelB.empresaId];
  // Pares (empresa, sede) sembrados: una prueba crea en A una sede con el mismo id que una de B.
  const pares = [hotelA, hotelB].flatMap((h) =>
    [h.sedeId, h.sedeSinRol].map((s) => `${h.empresaId}/${s}`),
  );
  const sobrantes = (columna: string) =>
    `empresa_id = ANY($1) AND NOT (empresa_id::text || '/' || ${columna}::text = ANY($2))`;
  const admin = conectarBasePrueba();
  try {
    // El inventario (#65) apunta a su sede sin borrado en cascada: se va antes que ella.
    for (const tabla of [
      'cierres_dia',
      'pagos_compania',
      'traslados_folio',
      'habitaciones_dejadas',
      'estadias',
      'salidas',
      'firmas_llegada',
      'llegadas',
      'cancelaciones',
      'noches_reserva',
      'reservas',
      'habitaciones_apartadas',
      'bloqueos',
      'grupos',
      'convenios',
      'planes',
      'politicas_sede',
      'precios_temporada',
      'tarifas_base',
      'temporadas',
      'habitaciones',
      'tipos_habitacion',
      'pisos',
    ]) {
      await admin.pool.query(`DELETE FROM ${tabla} WHERE empresa_id = ANY($1)`, [empresas]);
    }
    await admin.pool.query(`DELETE FROM roles_sede WHERE ${sobrantes('sede_id')}`, [
      empresas,
      pares,
    ]);
    await admin.pool.query(`DELETE FROM sedes WHERE ${sobrantes('id')}`, [empresas, pares]);
    await admin.pool.query("UPDATE sedes SET estado = 'activa' WHERE empresa_id = ANY($1)", [
      empresas,
    ]);
    // Una invitación pendiente impide desactivar su sede (#63): las que dejaron otros archivos se anulan.
    await admin.pool.query(
      "UPDATE invitaciones SET estado = 'anulada' WHERE estado = 'pendiente' AND empresa_id = ANY($1)",
      [empresas],
    );
  } finally {
    await admin.pool.end();
  }
}

/** Ids de las sedes que devuelve GET /sedes. */
export const idsDe = (r: Respuesta): string[] =>
  ((r.json?.sedes ?? []) as { sedeId: string }[]).map((s) => s.sedeId);
