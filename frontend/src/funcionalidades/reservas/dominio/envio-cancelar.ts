import type { Accion, ErrorCancelar } from './cancelacion';
import { esIncierto } from './cancelacion';
import type { Reserva } from './reserva';

export interface Pregunta {
  readonly reserva: Reserva;
  readonly accion: Accion;
  /** Dónde está, si se ve desde donde se pregunta: la reserva solo dice el tipo. */
  readonly habitacion?: string;
}

/** Un cambio que se mandó y del que no hay un sí. Cerrar la pregunta no lo detiene ni lo olvida. */
export interface EnvioCancelar extends Pregunta {
  /** null: esperando la respuesta. */
  readonly error: ErrorCancelar | null;
  /** Un intento anterior quedó sin respuesta: pudo haberse hecho. */
  readonly dudoso: boolean;
}
type Envios = readonly EnvioCancelar[];

const de = (reservaId: string) => (envio: EnvioCancelar) => envio.reserva.reservaId === reservaId;

export const envioDe = (envios: Envios, reservaId: string): EnvioCancelar | null =>
  envios.find(de(reservaId)) ?? null;

export const sinEnvio = (envios: Envios, reservaId: string): Envios =>
  envios.filter((envio) => !de(reservaId)(envio));

export function alEnviar(envios: Envios, pregunta: Pregunta): Envios {
  const { reservaId } = pregunta.reserva;
  const dudoso = envioDe(envios, reservaId)?.dudoso ?? false;
  return [...sinEnvio(envios, reservaId), { ...pregunta, error: null, dudoso }];
}

/** La API los da antes de mirar la reserva: no aclaran si el intento anterior quedó. */
const SIN_MIRAR: ReadonlySet<ErrorCancelar> = new Set([
  'muy-seguido',
  'sin-permiso',
  'pide-contrasena',
]);

export const alFallar = (envios: Envios, reservaId: string, error: ErrorCancelar): Envios =>
  envios.map((envio) => {
    if (!de(reservaId)(envio)) return envio;
    if (envio.dudoso && SIN_MIRAR.has(error)) return { ...envio, error: 'inesperado' };
    return { ...envio, error, dudoso: esIncierto(error) };
  });

/** Al cerrar la pregunta solo se sigue contando lo que quedó sin saberse; lo demás ya se leyó. */
export const alCerrar = (envios: Envios, reservaId: string): Envios =>
  envios.filter(
    (envio) => !de(reservaId)(envio) || envio.error === null || esIncierto(envio.error),
  );
