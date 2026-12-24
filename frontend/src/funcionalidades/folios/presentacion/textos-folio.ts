import { type Dinero, type Fecha, fechaEn } from '@gesthor/dominio';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { cargosPorRepartir, estaDividida, type Porcentajes } from '../dominio/cuentas';
import type { Folio, Medio, MotivoAnulacion, Movimiento, NocheCobrada } from '../dominio/folio';
import { nombreCuenta, textoQuienPaga, textoSaldos } from './textos-cuentas';

const ZONA = 'America/Bogota';
const DIA_Y_HORA = new Intl.DateTimeFormat('es-CO', {
  ...{ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true },
  timeZone: ZONA,
});

export const TEXTO_MEDIO: Readonly<Record<Medio, string>> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  nequi: 'Nequi',
  transferencia: 'Transferencia',
};

/** Lo dice de lo anotado: «Está repetido». */
export const TEXTO_MOTIVO: Readonly<
  Record<Movimiento['tipo'], Readonly<Record<MotivoAnulacion, string>>>
> = {
  consumo: {
    ...{ 'valor-equivocado': 'El valor está mal', repetido: 'Está repetido' },
    ...{ 'otra-cuenta': 'Es de otra reserva', 'no-recibido': 'No se consumió' },
    'medio-equivocado': '',
  },
  pago: {
    ...{ 'valor-equivocado': 'El valor está mal', repetido: 'Está repetido' },
    ...{ 'otra-cuenta': 'Es de otra reserva', 'no-recibido': 'No se recibió' },
    'medio-equivocado': 'La forma de pago está mal',
  },
};

export interface Renglon {
  readonly id: string;
  readonly que: string;
  readonly detalle: string;
  readonly monto: Dinero;
  /** Qué cuenta lo paga; null si la reserva no se dividió o ya no suma. */
  readonly quien: string | null;
  /** null: sale de la reserva, y aquí no se anula. */
  readonly movimiento: Movimiento | null;
}

const cuando = ({ registradoEn }: Pick<Movimiento, 'registradoEn'>): string =>
  DIA_Y_HORA.format(registradoEn);

/** «23 de dic, 11:02 a. m. · Está repetido» */
export const textoAnulado = ({ tipo, anulado }: Movimiento): string | null =>
  anulado && `${cuando(anulado)} · ${TEXTO_MOTIVO[tipo][anulado.motivo]}`;

/** «2 gaseosas», o «el pago por Nequi». */
export const nombreDe = ({ concepto, medio }: Movimiento): string =>
  concepto ??
  `el pago ${medio === 'efectivo' ? 'en' : medio === 'tarjeta' ? 'con' : 'por'} ${medio ? enFrase(medio) : ''}`;

const enFrase = (medio: Medio): string =>
  medio === 'nequi' ? 'Nequi' : TEXTO_MEDIO[medio].toLowerCase();

/** «2 noches a $ 150.000 y 1 noche a $ 170.000»: para responder por qué vale eso. */
function porNoche(noches: readonly NocheCobrada[]): string {
  const tramos: { precio: Dinero; cuantas: number }[] = [];
  for (const { precio } of noches) {
    const ultimo = tramos.at(-1);
    if (ultimo?.precio.esIgualA(precio)) ultimo.cuantas += 1;
    else tramos.push({ precio, cuantas: 1 });
  }
  return new Intl.ListFormat('es-CO').format(
    tramos.map(({ precio, cuantas }) => `${textoNoches(cuantas)} a ${textoDinero(precio)}`),
  );
}

/** Lo que se cobra: hospedaje o cobro por cancelar, y lo que consumió. */
export function cargos(folio: Folio, noLlego: boolean): readonly Renglon[] {
  const { noches, alojamiento, penalidad, movimientos } = folio;
  const quien = (monto: Dinero, partes: Porcentajes | null) =>
    partes && estaDividida(folio) ? textoQuienPaga(monto, partes) : null;
  const principal: readonly Renglon[] = penalidad
    ? penalidad.esCero()
      ? []
      : [
          {
            id: 'penalidad',
            que: noLlego ? 'Cobro porque no llegó' : 'Cobro por cancelar',
            detalle: 'Según las condiciones con que reservó',
            monto: penalidad,
            quien: quien(penalidad, folio.repartoHospedaje),
            movimiento: null,
          },
        ]
    : [
        {
          id: 'hospedaje',
          que: 'Hospedaje',
          detalle: porNoche(noches),
          monto: alojamiento,
          quien: quien(alojamiento, folio.repartoHospedaje),
          movimiento: null,
        },
      ];
  return [
    ...principal,
    ...movimientos
      .filter(({ tipo }) => tipo === 'consumo')
      .map((m) => ({
        id: m.id,
        que: m.concepto ?? '',
        detalle: cuando(m),
        monto: m.monto,
        quien: m.anulado ? null : quien(m.monto, m.porcentajes),
        movimiento: m,
      })),
  ];
}

/** Lo que ya pagó. Lo recibido antes del día de entrada es un anticipo. */
export const pagos = (folio: Folio, entrada: Fecha): readonly Renglon[] =>
  folio.movimientos.flatMap((m) =>
    m.tipo === 'pago' && m.medio
      ? [
          {
            id: m.id,
            que: `${fechaEn(m.registradoEn, ZONA) < entrada ? 'Anticipo' : 'Pago'}, ${enFrase(m.medio)}`,
            detalle: cuando(m),
            monto: m.monto,
            quien: estaDividida(folio) ? nombreCuenta(m.cuenta ?? 1) : null,
            movimiento: m,
          },
        ]
      : [],
  );

/** «Falta por pagar $ 132.000.» Si se dividió, lo de cada cuenta. */
export function textoSaldo(folio: Folio): string {
  const { saldo, cuentas } = folio;
  if (estaDividida(folio)) return textoSaldos(cuentas, cargosPorRepartir(folio));
  if (saldo.esCero()) return 'Todo pagado.';
  return saldo.esNegativo()
    ? `A favor del huésped: ${textoDinero(saldo.negar())}.`
    : `Falta por pagar ${textoDinero(saldo)}.`;
}
