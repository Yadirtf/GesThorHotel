import { type Dinero, type Fecha, fechaEn } from '@gesthor/dominio';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Folio, Medio, Movimiento, NocheCobrada } from '../dominio/folio';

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

export interface Renglon {
  readonly id: string;
  readonly que: string;
  readonly detalle: string;
  readonly monto: Dinero;
}

const cuando = ({ registradoEn }: Movimiento): string => DIA_Y_HORA.format(registradoEn);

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
  const principal: readonly Renglon[] = penalidad
    ? penalidad.esCero()
      ? []
      : [
          {
            id: 'penalidad',
            que: noLlego ? 'Cobro porque no llegó' : 'Cobro por cancelar',
            detalle: 'Según las condiciones con que reservó',
            monto: penalidad,
          },
        ]
    : [{ id: 'hospedaje', que: 'Hospedaje', detalle: porNoche(noches), monto: alojamiento }];
  return [
    ...principal,
    ...movimientos
      .filter(({ tipo }) => tipo === 'consumo')
      .map((m) => ({ id: m.id, que: m.concepto ?? '', detalle: cuando(m), monto: m.monto })),
  ];
}

/** Lo que ya pagó. Lo recibido antes del día de entrada es un anticipo. */
export const pagos = ({ movimientos }: Folio, entrada: Fecha): readonly Renglon[] =>
  movimientos.flatMap((m) =>
    m.tipo === 'pago' && m.medio
      ? [
          {
            id: m.id,
            que: `${fechaEn(m.registradoEn, ZONA) < entrada ? 'Anticipo' : 'Pago'}, ${TEXTO_MEDIO[m.medio].toLowerCase().replace('nequi', 'Nequi')}`,
            detalle: cuando(m),
            monto: m.monto,
          },
        ]
      : [],
  );

/** «Falta por pagar $ 132.000.» */
export function textoSaldo({ saldo }: Pick<Folio, 'saldo'>): string {
  if (saldo.esCero()) return 'Todo pagado.';
  return saldo.esNegativo()
    ? `A favor del huésped: ${textoDinero(saldo.negar())}.`
    : `Falta por pagar ${textoDinero(saldo)}.`;
}
