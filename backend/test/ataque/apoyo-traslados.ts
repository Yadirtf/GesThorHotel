import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { administradoras, quitarAdministradoras } from './apoyo-anular';
import { limpiarFolios, folioDe, sinFuga as sinFugaFolios } from './apoyo-folios';
import { compania, vaciarCompanias } from './apoyo-companias';
import { atacadas } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { type Rol } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, limpiarLlegadas, limpias } from './apoyo-llegadas';
import { conToken, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a pasar una cuenta a una empresa (#101): pedidos legítimos y lo que quedó debiendo. */
export const CARTERA = '/api/v1/cartera';
/** Lo de 0055: ni en una respuesta ni en el registro. */
const FUGA_TRASLADOS =
  /traslados?_(folio|anulado)|deuda_de_compania|companias_con_saldo|compania_sin_deuda|con_traslado|sin_traslado|no corresponde|plazo_dias/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaFolios(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_TRASLADOS);
}
/** Solo el código y el mensaje: ni cuánto debe ni cuánto se le fía. */
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
  expect(r.texto, muestra).not.toMatch(/000|\$/);
}

export const traslado = (companiaId: string, cambios: Record<string, unknown> = {}) => ({
  trasladoId: randomUUID() as string,
  cuenta: 1 as unknown,
  companiaId: companiaId as unknown,
  saldoVisto: '240000.00' as unknown,
  ...cambios,
});
export const rutaTraslados = (reservaId: string) => `${folioDe(reservaId)}/traslados`;
export const verTraslados = (llamar: Llamar, reservaId: string) =>
  llamar('GET', rutaTraslados(reservaId));
export const pasar = (llamar: Llamar, reservaId: string, cuerpo: unknown) =>
  llamar('POST', rutaTraslados(reservaId), cuerpo);
export const deshacerPase = (
  llamar: Llamar,
  reservaId: string,
  trasladoId: string,
  cuerpo: unknown = { motivo: 'cambio-la-cuenta' },
) => llamar('POST', `${rutaTraslados(reservaId)}/${trasladoId}/anulacion`, cuerpo);
export const estadoDe = (llamar: Llamar, companiaId: string, cursor?: string) =>
  llamar('GET', `${CARTERA}/${companiaId}${cursor === undefined ? '' : `?cursor=${cursor}`}`);

/** La pasa (falla la prueba si no da 200) y devuelve el pedido. */
export async function pasada(llamar: Llamar, reservaId: string, companiaId: string, cambios = {}) {
  const p = traslado(companiaId, cambios);
  sinFuga(await pasar(llamar, reservaId, p), 200, 'pasar');
  return p;
}

type Hotel = 'hotelA' | 'hotelB';
/** Una empresa a la que se le fía, como superusuario: registrarlas tiene tope por persona. */
export async function fiada(cupo: string | null = null, hotel: Hotel = 'hotelA'): Promise<string> {
  const { companiaId, nit, razonSocial, correo } = compania();
  await consultar(
    `INSERT INTO companias (empresa_id, id, nit, razon_social, correo, plazo_dias, cupo)
     VALUES ($1, $2, $3, $4, $5, 30, $6)`,
    [inject('entorno')[hotel].empresaId, companiaId, nit, razonSocial, correo, cupo],
  );
  return companiaId;
}

/** Una cuenta nueva con ese rol en la primera sede y, si se dice, otro en la segunda. Administradoras, solo de A. */
export async function conRoles(primera: Rol, segunda: Rol | null = null, hotel: Hotel = 'hotelA') {
  const { empresaId, sedeSinRol } = inject('entorno')[hotel];
  // Quien administra entra con dos pasos: ascenderla le cierra la sesión.
  const jefa = primera === 'administrador';
  const [e] = jefa ? await administradoras(1) : await recepcionistas(1, hotel);
  if (!jefa)
    await consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [
      ...[e!.miembroId, primera],
    ]);
  if (segunda)
    await consultar(
      'INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, $4)',
      [empresaId, e!.miembroId, sedeSinRol, segunda],
    );
  return { ...e!, enOtra: conToken(e!.token, sedeSinRol) };
}

/** Un tipo con habitaciones limpias que se van usando de a una. */
export async function hotelListo(dueno: Llamar, n: number) {
  const t = await enVenta(dueno, n);
  await limpias(t.ids);
  let usadas = 0;
  /** Dos noches desde hoy, $ 240.000, sin check-in. */
  const reservada = async (llamar: Llamar, cambios: Record<string, unknown> = {}) =>
    (
      await vendida(llamar, t.tipoId, {
        ...{ habitacionId: t.ids[(usadas += 1) - 1], entrada: dia(0), salida: dia(2) },
        ...cambios,
      })
    ).p.reservaId;
  /** Lo mismo, con el check-in hecho. */
  const conLlegada = async (llamar: Llamar, cambios: Record<string, unknown> = {}) => {
    const id = await reservada(llamar, cambios);
    return { id, llegadaId: await alojada(llamar, id) };
  };
  return { ...t, reservada, conLlegada };
}
export type HotelListo = Awaited<ReturnType<typeof hotelListo>>;

/** Lo que debe la empresa en toda la cadena, cuántos renglones tiene y cuántos eventos dejaron. */
export async function debe(companiaId: string): Promise<[number, number, number]> {
  const [r] = await consultar<{ suma: number; n: number; e: number }>(
    `SELECT coalesce(sum(monto), 0)::int AS suma, count(*)::int AS n,
            (SELECT count(*)::int FROM plataforma.outbox WHERE carga->>'companiaId' = $1::text
                AND tipo IN ('folios.saldo-trasladado', 'folios.traslado-deshecho')) AS e
       FROM traslados_folio WHERE compania_id = $1::uuid`,
    [companiaId],
  );
  return [r!.suma, r!.n, r!.e];
}

/** Los saldos de cada cuenta de esa reserva: con algo pasado a una empresa, ninguno puede quedar a favor. */
export async function sinSobras(llamar: Llamar, reservaId: string, muestra = ''): Promise<void> {
  const r = await llamar('GET', folioDe(reservaId));
  sinFuga(r, 200, muestra);
  for (const c of r.json!.cuentas as { numero: number; saldo: string }[])
    expect(c.saldo, `${muestra}: la cuenta ${c.numero} quedó a favor`).not.toMatch(/^-/);
}

const foto = () =>
  consultar(
    `SELECT to_jsonb(t)::text AS fila FROM traslados_folio t WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(c)::text FROM companias c WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo ~ '^(folios|companias)[.]' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` puede pasar, deshacer ni cambiar una empresa. */
export async function sinPasar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

/** Lo pasado apunta a la reserva y a la empresa; el check-in, a la reserva: se van en ese orden. */
export async function limpiarTraslados(): Promise<void> {
  await quitarAdministradoras();
  await consultar('DELETE FROM pagos_compania WHERE empresa_id = ANY($1)', [atacadas()]);
  await consultar('DELETE FROM traslados_folio WHERE empresa_id = ANY($1)', [atacadas()]);
  await consultar('DELETE FROM repartos_folio WHERE empresa_id = ANY($1)', [atacadas()]);
  await consultar('DELETE FROM movimientos_folio WHERE empresa_id = ANY($1)', [atacadas()]);
  await limpiarLlegadas();
  await limpiarFolios();
  await vaciarCompanias();
}
