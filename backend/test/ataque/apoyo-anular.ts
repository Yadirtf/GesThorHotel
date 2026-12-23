import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { cargar, consumo, folioDe, pagar, pago, sinFuga as sinFugaFolios } from './apoyo-folios';
import { administradoraConSesion, miembroDe } from './apoyo-gestion-segundo-factor';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, type Empleado } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a anular un consumo o un pago (#87): pedidos legítimos, administradoras nuevas y lo guardado. */
export type Tipo = 'consumos' | 'pagos';
const FUGA_ANULAR =
  /anula_id|anulacion_copia|una_anulacion|movimientos_folio|inverso|no corresponde/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaFolios(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_ANULAR);
}
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(r.json, muestra).not.toHaveProperty('saldo');
}

export const rutaAnular = (reservaId: string, tipo: Tipo, movimientoId: string) =>
  `${folioDe(reservaId)}/${tipo}/${movimientoId}/anulacion`;
export const anular = (
  llamar: Llamar,
  reservaId: string,
  tipo: Tipo,
  movimientoId: string,
  cuerpo: unknown = { motivo: 'repetido' },
) => llamar('POST', rutaAnular(reservaId, tipo, movimientoId), cuerpo);

/** Un agua de $ 5.000 y $ 100.000 en efectivo sobre $ 240.000: faltan $ 145.000. */
export async function conMovimientos(llamar: Llamar, reservaId: string) {
  const agua = consumo();
  const efectivo = pago({ monto: '100000.00', saldoVisto: '245000.00' });
  sinFuga(await cargar(llamar, reservaId, agua), 200, 'consumo');
  const r = await pagar(llamar, reservaId, efectivo);
  sinFuga(r, 200, 'pago');
  expect(r.json?.saldo).toBe('145000.00');
  return { consumos: agua.movimientoId, pagos: efectivo.movimientoId, agua, efectivo };
}

const nombradas: string[] = [];
/** Administradoras nuevas de la primera sede de A: anular tiene tope por cuenta y las sembradas las usan todos. */
export async function administradoras(n: number): Promise<Empleado[]> {
  const personal: Empleado[] = [];
  for (let i = 0; i < n; i += 1) {
    const { cuenta, sesion } = await administradoraConSesion();
    const miembroId = await miembroDe(cuenta.cuentaId);
    nombradas.push(miembroId);
    const llamar = conToken(sesion.token, inject('entorno').hotelA.sedeId);
    personal.push({ miembroId, cuentaId: cuenta.cuentaId, token: sesion.token, llamar });
  }
  return personal;
}
export const quitarAdministradoras = () =>
  consultar('DELETE FROM roles_sede WHERE miembro_id = ANY($1)', [nombradas]);

/** Renglones que anulan a otro en esa reserva, y sus eventos, como superusuario. */
export async function anulaciones(
  reservaId: string,
): Promise<[renglones: number, eventos: number]> {
  const [r] = await consultar<{ renglones: number; eventos: number }>(
    `SELECT (SELECT count(*)::int FROM movimientos_folio
              WHERE reserva_id = $1::uuid AND anula_id IS NOT NULL) AS renglones,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo LIKE 'folios.%-anulado' AND carga->>'reservaId' = $1::text) AS eventos`,
    [reservaId],
  );
  return [r!.renglones, r!.eventos];
}

/** El id del renglón que anuló a ese, según la respuesta. */
export const inversoDe = (r: Respuesta, movimientoId: string): string => {
  const todos = (r.json?.movimientos ?? []) as {
    readonly id: string;
    readonly anulacion: { readonly anulaId: string } | null;
  }[];
  return todos.find((m) => m.anulacion?.anulaId === movimientoId)?.id ?? randomUUID();
};
