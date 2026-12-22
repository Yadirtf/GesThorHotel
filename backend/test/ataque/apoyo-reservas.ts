import { randomBytes, randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { Semaforo } from '../../src/compartido/infraestructura/concurrencia/semaforo';
import {
  HasheadorArgon2,
  LIMITES_ARGON2,
} from '../../src/modulos/identidad/infraestructura/hasheador-argon2';
import { sembrarMiembro } from '../integracion/rls/semillas';
import { dia, sinFuga, tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { precios, TARIFAS } from './apoyo-tarifas';
import { ipNueva, pedir, type Respuesta } from './cliente';

/** Apoyo de los ataques a la reserva rápida (#80): pedidos legítimos, personal nuevo y foto de lo vendido. */
export const RESERVAS = '/api/v1/reservas';
type Hotel = 'hotelA' | 'hotelB';

export const pedido = (tipoId: string, cambios: Record<string, unknown> = {}) => ({
  reservaId: randomUUID() as string,
  tipoId,
  entrada: dia(10) as unknown,
  salida: dia(12) as unknown,
  personas: 2 as unknown,
  huespedId: null as unknown,
  totalVisto: '240000.00' as unknown,
  ...cambios,
});
export type Pedido = ReturnType<typeof pedido>;

/** Un tipo para dos, a $ 120.000 la noche, con `n` habitaciones, en la sede de quien llama. */
export async function enVenta(llamar: Llamar, n: number, igualA?: TipoSembrado) {
  const t = await tipoCon(llamar, n, igualA);
  const r = await llamar('PATCH', TARIFAS, { precios: precios(t.tipoId, '120000') });
  expect(r.estado, r.texto).toBe(200);
  return t;
}

export interface Empleado {
  readonly llamar: Llamar;
  readonly token: string;
  readonly miembroId: string;
  readonly cuentaId: string;
}
const contratados: string[] = [];

/**
 * `n` cuentas nuevas de recepción que ya entraron: reservar tiene tope por cuenta y las sembradas las comparten todos
 * los archivos de ataque.
 */
export async function recepcionistas(n: number, hotel: Hotel = 'hotelA', sede?: string) {
  const { empresaId, sedeId } = inject('entorno')[hotel];
  const contrasena = randomBytes(18).toString('base64url');
  const hash = await new HasheadorArgon2(new Semaforo(LIMITES_ARGON2)).hashear(contrasena);
  const personal: Empleado[] = [];
  for (let i = 0; i < n; i += 1) {
    const correo = `ataque-${randomUUID()}@gesthor.test`;
    const cuentaId = await sembrarMiembro(empresaId, { correo, hash });
    const [m] = await consultar<{ id: string }>('SELECT id FROM miembros WHERE cuenta_id = $1', [
      cuentaId,
    ]);
    const miembroId = m!.id;
    contratados.push(miembroId);
    await consultar(
      `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
      [empresaId, miembroId, sede ?? sedeId],
    );
    const { token } = await entrarCon({ correo, contrasena, miembroId });
    personal.push({ miembroId, cuentaId, token, llamar: conToken(token, sede ?? sedeId) });
  }
  return personal;
}

/** Llama siempre desde la misma IP, nueva, con ese token. */
export function conToken(token: string, sede: string): Llamar {
  const desde = ipNueva();
  const cabeceras = { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': sede };
  return (metodo, ruta, cuerpo) => pedir(metodo, ruta, { cuerpo, cabeceras, desde });
}

/** Quita el rol a las cuentas que creó este archivo. */
export const despedir = () =>
  consultar('DELETE FROM roles_sede WHERE miembro_id = ANY($1)', [contratados]);

export const reservar = (llamar: Llamar, cuerpo: unknown): Promise<Respuesta> =>
  llamar('POST', RESERVAS, cuerpo);

/** Vende (falla la prueba si no da 201) y devuelve lo pedido y lo que respondió la API. */
export async function vendida(llamar: Llamar, tipoId: string, cambios = {}) {
  const p = pedido(tipoId, cambios);
  const r = await reservar(llamar, p);
  sinFuga(r, 201, 'vender');
  return { p, r, numero: r.json!.numero as number };
}

/** Todo lo vendido en los dos hoteles y sus eventos, como superusuario, para comparar antes y después. */
export const fotoVentas = (): Promise<object[]> => {
  const { hotelA, hotelB } = inject('entorno');
  const de = (tabla: string) =>
    `SELECT '${tabla}' AS t, to_jsonb(x)::text AS fila FROM ${tabla} x WHERE empresa_id = ANY($1)`;
  return consultar(
    `${['reservas', 'noches_reserva', 'estadias'].map(de).join(' UNION ALL ')}
      UNION ALL SELECT 'evento', id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo = 'reservas.reserva-creada' ORDER BY 1, 2`,
    [[hotelA.empresaId, hotelB.empresaId]],
  );
};

/** Nada de lo que intente `trabajo` puede vender ni cambiar lo vendido. */
export async function sinVender(trabajo: () => Promise<void>): Promise<void> {
  const antes = await fotoVentas();
  await trabajo();
  expect(await fotoVentas()).toEqual(antes);
}

/** Pares de estadías de una misma habitación que comparten alguna noche. Siempre debe ser 0. */
export async function cruces(): Promise<number> {
  const [r] = await consultar<{ n: number }>(
    `SELECT count(*)::int AS n FROM estadias a JOIN estadias b
       ON a.empresa_id = b.empresa_id AND a.habitacion_id = b.habitacion_id AND a.id < b.id
      AND a.entrada < b.salida AND b.entrada < a.salida
      AND a.liberada_por IS NULL AND b.liberada_por IS NULL`,
    [],
  );
  return r!.n;
}

/** Cada reserva de la empresa con sus noches, estadías y eventos: una venta completa es [noches, 1, 1]. */
export const piezas = (empresaId: string) =>
  consultar<{ id: string; numero: number; noches: number; estadias: number; eventos: number }>(
    `SELECT r.id, r.numero,
            (SELECT count(*)::int FROM noches_reserva n WHERE n.empresa_id = r.empresa_id AND n.reserva_id = r.id) AS noches,
            (SELECT count(*)::int FROM estadias e WHERE e.empresa_id = r.empresa_id AND e.reserva_id = r.id) AS estadias,
            (SELECT count(*)::int FROM plataforma.outbox o WHERE o.empresa_id = r.empresa_id
                AND o.tipo = 'reservas.reserva-creada' AND o.carga->>'reservaId' = r.id::text) AS eventos
       FROM reservas r WHERE r.empresa_id = $1 ORDER BY r.sede_id, r.numero`,
    [empresaId],
  );

/** Con el estado, sin nada interno y solo el código y el mensaje: ni de quién es ni qué hay guardado. */
export function choque(r: Respuesta, esperado: string, muestra = esperado): void {
  sinFuga(r, 409, muestra);
  expect(r.json?.codigo, muestra).toBe(esperado);
  expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
}
