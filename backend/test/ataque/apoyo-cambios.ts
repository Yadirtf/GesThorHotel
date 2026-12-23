import { expect, inject } from 'vitest';
import { correrEstadias } from '../integracion/rls/sembrar-estadia';
import { dia, sinFuga as sinFugaReservas } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { POLITICAS, politica } from './apoyo-politicas';
import { RESERVAS } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a mover una reserva y cambiarle las fechas (#85): pedidos legítimos y foto de lo guardado. */
/** Lo de 0038: ni en una respuesta ni en el registro. */
export const FUGA_CAMBIOS =
  /sus_noches|noches_de_su|quitar_solo|se cobran|liberada_por|habitacion_id|no se movi|deadlock|\b40P01\b|\b23514\b|\b42501\b/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaReservas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CAMBIOS);
}
export function niega(r: Respuesta, codigo: string, muestra = codigo): void {
  sinFuga(r, 409, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
}

export const cuerpo = (
  habitacionId: string,
  [desde, hasta] = [10, 12],
  cambios: Record<string, unknown> = {},
) => ({
  habitacionId: habitacionId as unknown,
  entrada: dia(desde) as unknown,
  salida: dia(hasta) as unknown,
  versionVista: 1 as unknown,
  totalVisto: null as unknown,
  ...cambios,
});
export const mover = (llamar: Llamar, reservaId: string, pedido: unknown) =>
  llamar('PUT', `${RESERVAS}/${reservaId}/estadia`, pedido);
export const cotizar = (llamar: Llamar, reservaId: string, habitacionId: string, dias = [10, 12]) =>
  llamar(
    'GET',
    `${RESERVAS}/${reservaId}/cambio?${new URLSearchParams({
      habitacionId,
      entrada: dia(dias[0]!),
      salida: dia(dias[1]!),
    }).toString()}`,
  );
export const cancelar = (llamar: Llamar, id: string, penalidadVista = '0.00') =>
  llamar('POST', `${RESERVAS}/${id}/cancelacion`, { motivo: 'huesped', penalidadVista });

interface Guardada {
  readonly habitacion: string;
  readonly entrada: string;
  readonly salida: string;
  readonly version: number;
  readonly total: string;
  readonly eventos: number;
}
/** Dónde quedó, como superusuario. */
export async function guardada(reservaId: string): Promise<Guardada> {
  const [fila] = await consultar<Guardada>(
    `SELECT habitacion_id AS habitacion, entrada::text, salida::text, version,
            (SELECT sum(precio)::text FROM noches_reserva n WHERE n.reserva_id = e.reserva_id) AS total,
            (SELECT count(*)::int FROM plataforma.outbox
              WHERE tipo = 'reservas.estadia-cambiada' AND carga->>'reservaId' = $1::text) AS eventos
       FROM estadias e WHERE reserva_id = $1::uuid`,
    [reservaId],
  );
  return fila!;
}

/** Todo lo vendido en los dos hoteles y los cambios anotados. */
const foto = () => {
  return consultar(
    `${['estadias', 'noches_reserva', 'cancelaciones', 'reservas'].map((t) => `SELECT to_jsonb(x)::text AS fila FROM ${t} x WHERE empresa_id = ANY($1)`).join(' UNION ALL ')}
     UNION ALL SELECT id::text FROM plataforma.outbox WHERE empresa_id = ANY($1) AND tipo LIKE 'reservas.%' ORDER BY 1`,
    [atacadas()],
  );
};
export async function sinCambios(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}
/** Las empresas atacadas: la base del CI trae además lo que sembraron las pruebas de integración. */
export const atacadas = () => [
  inject('entorno').hotelA.empresaId,
  inject('entorno').hotelB.empresaId,
];

/** Estadías cuyas noches con precio no son exactamente las que ocupan. Siempre 0. */
export const descuadradas = async () =>
  (
    await consultar(
      `SELECT 1 FROM estadias e LEFT JOIN noches_reserva n USING (empresa_id, sede_id, reserva_id)
        WHERE e.empresa_id = ANY($1)
        GROUP BY e.empresa_id, e.id, e.entrada, e.salida
       HAVING count(n.fecha) <> e.salida - e.entrada OR min(n.fecha) <> e.entrada OR max(n.fecha) <> e.salida - 1`,
      [atacadas()],
    )
  ).length;

/** Como si el tiempo hubiera pasado: la API usa el reloj de verdad. */
export const correr = (id: string, desde: number, hasta: number) =>
  consultar(correrEstadias('reserva_id'), [id, dia(desde), dia(hasta)]);

/** Las políticas con que se vende desde ahora. */
export async function condiciones(dueno: Llamar, cambios: Record<string, unknown>) {
  const { version } = (await dueno('GET', POLITICAS)).json as { version: number };
  const r = await dueno('PUT', POLITICAS, politica({ horaSalida: '00:00', ...cambios, version }));
  sinFuga(r, 200, 'políticas');
}

/** Lo cancelado apunta a su reserva y la estadía a lo cancelado: se van antes de restaurar los hoteles. */
export async function limpiar(): Promise<void> {
  const empresas = [atacadas()];
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', empresas);
  await consultar('DELETE FROM cancelaciones WHERE empresa_id = ANY($1)', empresas);
  await restaurarHoteles();
}
