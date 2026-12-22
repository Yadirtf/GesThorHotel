import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { errorHuespedes, type ErrorHuespedes } from './errores-huespedes';
import type { Responsable } from './responsable';
import { VERSION_VIGENTE } from './textos-autorizacion';

export const CANALES = ['presencial', 'telefono', 'whatsapp'] as const;
export type Canal = (typeof CANALES)[number];

/** Una autorización o su retiro. No cambia nunca: lo que pase después es otra, con el número siguiente. */
export interface Autorizacion {
  readonly numero: number;
  readonly decision: 'otorgada' | 'revocada';
  readonly versionTexto: string;
  /** El responsable que decía el texto. */
  readonly responsable: number;
  readonly canal: Canal;
  readonly registradaEn: Date;
}
/** La que se va a guardar: la fecha la pone la base. */
export interface AutorizacionNueva extends Omit<Autorizacion, 'registradaEn'> {
  /** Por WhatsApp, el celular al que se le envió el texto: ese chat es el soporte. */
  readonly telefono: string | null;
}

export interface AutorizacionPedida {
  readonly versionTexto: string;
  readonly responsable: number;
  readonly canal: Canal;
}

/** Solo vale el sí a lo que se le leyó hoy: el texto vigente, con los datos actuales del hotel. */
export function otorgar(
  { versionTexto, responsable, canal }: AutorizacionPedida,
  vigente: Responsable | null,
  { telefono, numero }: { readonly telefono: string | null; readonly numero: number },
): Resultado<AutorizacionNueva, ErrorHuespedes> {
  if (!vigente) return fallo(errorHuespedes('autorizacion.sin_contacto'));
  if (versionTexto !== VERSION_VIGENTE || responsable !== vigente.numero) {
    return fallo(errorHuespedes('autorizacion.version_vieja'));
  }
  const enviadoA = canal === 'whatsapp' ? telefono : null;
  if (canal === 'whatsapp' && !enviadoA) {
    return fallo(errorHuespedes('autorizacion.falta_telefono'));
  }
  const decision = 'otorgada';
  return exito({ numero, decision, versionTexto, responsable, canal, telefono: enviadoA });
}

/** Retira lo que había autorizado, con el texto de entonces. */
export const revocar = (previa: Autorizacion, canal: Canal): AutorizacionNueva => ({
  numero: previa.numero + 1,
  decision: 'revocada',
  versionTexto: previa.versionTexto,
  responsable: previa.responsable,
  canal,
  telefono: null,
});

/** Repetir la misma decisión no deja otra constancia. Dos retiros son el mismo, venga por donde venga. */
export const esLaMisma = (a: Autorizacion, b: Omit<AutorizacionNueva, 'telefono'>): boolean =>
  a.decision === b.decision &&
  (a.decision === 'revocada' ||
    (a.versionTexto === b.versionTexto && a.responsable === b.responsable && a.canal === b.canal));
