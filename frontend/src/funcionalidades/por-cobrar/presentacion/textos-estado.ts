import { type Dinero, fechaEn } from '@gesthor/dominio';

import { medioEnFrase } from '@/compartido/dominio/medios-pago';
import { textoCuando, textoDia } from '@/compartido/dominio/textos-tiempo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import {
  type ErrorVer,
  type EstadoDeCuenta,
  leQueda,
  type LoPagado,
  type MotivoDeCuenta,
  type MotivoDePago,
  type Renglon,
  type Retencion,
} from '../dominio/estado-de-cuenta';

export interface TextoAviso {
  readonly titulo: string;
  readonly detalle: string;
}

export const TEXTO_RETENCION: Readonly<Record<Retencion, string>> = {
  retefuente: 'Retefuente',
  reteica: 'ReteICA',
  reteiva: 'ReteIVA',
};

const COMUNES = {
  'valor-equivocado': 'El valor está mal',
  'empresa-equivocada': 'Es de otra empresa',
  'medio-equivocado': 'La forma de pago está mal',
  'impuesto-equivocado': 'Es otro impuesto',
};
export const TEXTO_MOTIVO: Readonly<
  Record<LoPagado['clase'], Readonly<Record<MotivoDePago, string>>>
> = {
  pago: { ...COMUNES, repetido: 'Está repetido', 'no-recibido': 'No se recibió' },
  retencion: { ...COMUNES, repetido: 'Está repetida', 'no-recibido': 'La empresa no lo retuvo' },
};
const DE_CUENTA: Readonly<Record<MotivoDeCuenta, string>> = {
  'empresa-equivocada': 'Era otra empresa',
  'cambio-la-cuenta': 'Había que corregir la cuenta',
  'empresa-no-acepta': 'La empresa no la iba a pagar',
};

/** «Debe $ 1.250.000» o «No debe nada». */
export const textoDeuda = (saldo: Dinero): string =>
  saldo.esCero() ? 'No debe nada' : `Debe ${textoDinero(saldo)}`;

/** Cuánto plazo tiene y cuánto se le puede fiar todavía. */
export function textosCredito(estado: EstadoDeCuenta): readonly string[] {
  const { credito } = estado;
  if (!credito) return ['Paga al salir: no se le pasan más cuentas.'];
  const { plazoDias, cupo } = credito;
  const queda = leQueda(estado);
  return [
    `Plazo de ${plazoDias === 1 ? '1 día' : `${plazoDias} días`} desde la factura.`,
    !cupo || !queda
      ? 'Sin tope.'
      : queda.esCero()
        ? `Llegó a su tope de ${textoDinero(cupo)}.`
        : queda.esNegativo()
          ? `Pasó su tope de ${textoDinero(cupo)} por ${textoDinero(queda.negar())}.`
          : `Tope ${textoDinero(cupo)}. Le quedan ${textoDinero(queda)}.`,
  ];
}

/** «Reserva 1203», «Pago, transferencia» o «Retención, ReteICA». */
export const nombreRenglon = (r: Renglon): string =>
  r.clase === 'cuenta'
    ? `Reserva ${r.numero}`
    : r.clase === 'pago'
      ? `Pago, ${medioEnFrase(r.medio)}`
      : `Retención, ${TEXTO_RETENCION[r.retencion]}`;

/** «el pago por transferencia» o «la retención de ReteICA». */
export const enFrase = (r: LoPagado): string =>
  r.clase === 'retencion'
    ? `la retención de ${TEXTO_RETENCION[r.retencion]}`
    : `el pago ${r.medio === 'efectivo' ? 'en' : r.medio === 'tarjeta' ? 'con' : 'por'} ${medioEnFrase(r.medio)}`;

/** «3 de diciembre a 5 de diciembre · Cuenta 2». */
export function detalleDe(r: Renglon): string | null {
  if (r.clase !== 'cuenta') return null;
  const hoy = fechaEn(new Date(), 'America/Bogota');
  const fechas = `${textoDia(r.entrada, hoy)} a ${textoDia(r.salida, hoy)}`;
  return r.cuenta > 1 ? `${fechas} · Cuenta ${r.cuenta}` : fechas;
}

/** Para distinguirlo de cuándo se deshizo. */
export const registradoComo = ({ clase }: Renglon): string =>
  clase === 'pago' ? 'Registrado' : 'Registrada';

export const textoQuien = (porQuien: string | null): string => porQuien ?? 'No se sabe quién';

/** Si ya no cuenta: cómo se llama eso y «24 de dic, 9:10 a. m., por Laura Prueba · Está repetido». */
export function deshechoDe(
  r: Renglon,
): { readonly estado: string; readonly detalle: string } | null {
  if (!r.deshecho) return null;
  const { en, porQuien } = r.deshecho;
  const porque =
    r.clase === 'cuenta' ? DE_CUENTA[r.deshecho.motivo] : TEXTO_MOTIVO[r.clase][r.deshecho.motivo];
  return {
    estado: r.clase === 'cuenta' ? 'Deshecha' : r.clase === 'pago' ? 'Anulado' : 'Anulada',
    detalle: `${textoCuando(en)}${porQuien ? `, por ${porQuien}` : ''} · ${porque}`,
  };
}

export const SUMA_SEDES = 'Suma las sedes donde puedes ver las cuentas.';
const VUELVE = 'Vuelve a intentarlo en un momento.';
export const TEXTO_VER: Readonly<Record<ErrorVer, TextoAviso>> = {
  'no-encontrada': {
    titulo: 'No encontramos esa empresa',
    detalle: 'Vuelve a la lista para ver las que te deben.',
  },
  'sin-permiso': {
    titulo: 'Esto lo ve el dueño, el administrador o el contador',
    detalle: 'Si lo necesitas, pídele al dueño que revise tu rol.',
  },
  'muy-seguido': {
    titulo: 'Consultaste muchas veces seguidas',
    detalle: 'Espera un minuto y vuelve a intentarlo.',
  },
  'sin-conexion': { titulo: 'No pudimos conectar', detalle: 'Revisa tu internet.' },
  inesperado: { titulo: 'No pudimos traer la cuenta', detalle: VUELVE },
};
export const detalleDeLista = (error: ErrorVer): string =>
  error === 'inesperado' ? VUELVE : TEXTO_VER[error].detalle;
