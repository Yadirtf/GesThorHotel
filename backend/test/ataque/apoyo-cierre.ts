import { fechaEn, horaEn, sumarDias } from '@gesthor/dominio';
import { expect } from 'vitest';
import { correrEstadias, SEMBRAR_ESTADIA } from '../integracion/rls/sembrar-estadia';
import { atacadas, FUGA_CAMBIOS } from './apoyo-cambios';
import { sinFuga as sinFugaReservas } from './apoyo-disponibilidad';
import { limpiarFolios } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { FUGA_LLEGADAS, limpiarLlegadas } from './apoyo-llegadas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a cerrar el día (#109): reservas que no llegaron, pedidos y foto de todo lo que escribe. */
export const CIERRE = '/api/v1/cierre-dia';
/** Lo de 0062: ni en una respuesta ni en el registro. */
export const FUGA_CIERRE =
  /cierres_dia|cerrar_dias_en_orden|estadias_sin_salida|abiertaPor|abierto_por|empresa_id|sede_id|una reserva cancelada no solt|día terminado y después/i;

const ZONA = 'America/Bogota';
const AHORA = new Date();
/** La noche que corre, en días: 0 es esa y −1 la última que terminó. Antes de las 5 a. m. sigue siendo la de ayer. */
const NOCHE = sumarDias(fechaEn(AHORA, ZONA), horaEn(AHORA, ZONA) < '05:00' ? -1 : 0);
export const noche = (n: number): string => sumarDias(NOCHE, n);
export const AYER = noche(-1);

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaReservas(r, estado, muestra);
  for (const fuga of [FUGA_CIERRE, FUGA_LLEGADAS, FUGA_CAMBIOS])
    expect(r.texto, muestra).not.toMatch(fuga);
}
/** 409 con ese código, el mensaje y nada más: ni cuál reserva ni por qué. */
export function niega(r: Respuesta, codigo: string, muestra = codigo): void {
  sinFuga(r, 409, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
}

export interface Marca {
  readonly reservaId: string;
  readonly penalidadVista: string;
  readonly senalesVistas: boolean;
}
export const marca = (reservaId: string, penalidadVista = '0.00'): Marca => ({
  ...{ reservaId, penalidadVista, senalesVistas: true },
});
export const pedido = (noLlegaron: readonly unknown[] = [], cambios = {}) => ({
  ...{ desde: AYER as unknown, hasta: AYER as unknown, noLlegaron: noLlegaron as unknown },
  ...cambios,
});
export const ver = (llamar: Llamar) => llamar('GET', CIERRE);
export const cerrar = (llamar: Llamar, cuerpo: unknown = pedido()) =>
  llamar('POST', CIERRE, cuerpo);

export interface Pendiente {
  readonly reservaId: string;
  readonly huesped: string | null;
  readonly noLlego: { readonly penalidad: string; readonly hastaCuando: string } | null;
  readonly conSenales: boolean;
}
export const llegadasDe = (r: Respuesta) => (r.json?.llegadas ?? []) as Pendiente[];
export const salidasDe = (r: Respuesta) => (r.json?.salidas ?? []) as Pendiente[];

interface Sede {
  readonly empresaId: string;
  readonly sedeId: string;
}
/** Como si el último día cerrado de la sede fuera ese: lo demás queda por cerrar. */
export const cerradoHasta = async ({ empresaId, sedeId }: Sede, fecha: string) => {
  await consultar('DELETE FROM cierres_dia WHERE sede_id = $1', [sedeId]);
  await consultar('INSERT INTO cierres_dia VALUES ($1, $2, $3, 1)', [empresaId, sedeId, fecha]);
};
export const sinCierres = () =>
  consultar('DELETE FROM cierres_dia WHERE empresa_id = ANY($1)', [atacadas()]);
export const cerrados = async (sedeId: string): Promise<string[]> =>
  (
    await consultar<{ fecha: string }>(
      'SELECT fecha::text FROM cierres_dia WHERE sede_id = $1 ORDER BY fecha',
      [sedeId],
    )
  ).map((f) => f.fecha);

/** Una reserva directo en la base, a $ 100.000 la noche, entre esas noches: la API ya no vendería el pasado. */
export async function reservada(empresaId: string, habitacionId: string, desde = -1, hasta = 1) {
  const [fila] = await consultar<{ reservaId: string }>(SEMBRAR_ESTADIA, [
    ...[empresaId, habitacionId, noche(desde), noche(hasta)],
  ]);
  const { reservaId } = fila!;
  await consultar(
    `INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
     SELECT empresa_id, sede_id, reserva_id, d::date, 100000
       FROM estadias, generate_series(entrada, salida - 1, '1 day') d WHERE reserva_id = $1`,
    [reservaId],
  );
  return reservaId;
}
export const correr = (reservaId: string, desde: number, hasta: number) =>
  consultar(correrEstadias('reserva_id'), [reservaId, noche(desde), noche(hasta)]);
/** Con un aviso de esos días, no llegar cuesta el 20 %. null: nunca cuesta. */
export const conAviso = (sedeId: string, dias: number | null) =>
  consultar('UPDATE politicas_sede SET dias_cancelacion_gratis = $2 WHERE sede_id = $1', [
    ...[sedeId, dias],
  ]);

interface Quedo {
  /** Motivo y cobro, o null. */
  readonly cancelada: string | null;
  readonly suelta: boolean;
  readonly llego: boolean;
  readonly marcas: number;
}
/** Lo guardado de esa reserva, como superusuario. */
export const quedo = async (reservaId: string): Promise<Quedo> =>
  (
    await consultar<Quedo>(
      `SELECT (SELECT motivo || ' ' || penalidad FROM cancelaciones c WHERE c.reserva_id = $1::uuid) AS cancelada,
              liberada_por IS NOT NULL AS suelta, llegada_id IS NOT NULL AS llego,
              (SELECT count(*)::int FROM plataforma.outbox WHERE tipo = 'reservas.no-show-marcado'
                  AND carga->>'reservaId' = $1::text) AS marcas
         FROM estadias WHERE reserva_id = $1::uuid`,
      [reservaId],
    )
  )[0]!;
export const INTACTA: Quedo = { cancelada: null, suelta: false, llego: false, marcas: 0 };
export const marcada = (cobro = '0.00'): Quedo => ({
  ...{ cancelada: `no-show ${cobro}`, suelta: true, llego: false, marcas: 1 },
});

/** Reservas alojadas y canceladas a la vez, o a medias: canceladas sin soltar las noches, o al revés. Siempre 0. */
export const contradichas = async (): Promise<number> =>
  (
    await consultar(
      `SELECT 1 FROM estadias e LEFT JOIN cancelaciones c USING (empresa_id, reserva_id)
        WHERE e.empresa_id = ANY($1)
          AND ((e.llegada_id IS NOT NULL AND c.reserva_id IS NOT NULL)
            OR (e.liberada_por IS NULL) <> (c.reserva_id IS NULL))`,
      [atacadas()],
    )
  ).length;

export const eventosDeCierre = (sedeId: string) =>
  consultar<{ carga: Record<string, unknown>; usuario: string }>(
    `SELECT carga, usuario_id AS usuario FROM plataforma.outbox
      WHERE sede_id = $1 AND tipo = 'cierre.dia-cerrado' ORDER BY ocurrido_en`,
    [sedeId],
  );

const foto = () =>
  consultar(
    `${['cierres_dia', 'cancelaciones', 'estadias'].map((t) => `SELECT to_jsonb(x)::text AS fila FROM ${t} x WHERE empresa_id = ANY($1)`).join(' UNION ALL ')}
     UNION ALL SELECT id::text FROM plataforma.outbox
       WHERE empresa_id = ANY($1) AND tipo ~ '^(cierre|reservas)[.]' ORDER BY 1`,
    [atacadas()],
  );
/** Nada de lo que intente `trabajo` cierra un día, marca a nadie ni deja un evento. */
export async function sinCerrar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

export async function limpiarCierres(): Promise<void> {
  await sinCierres();
  await limpiarFolios();
  await limpiarLlegadas();
}
