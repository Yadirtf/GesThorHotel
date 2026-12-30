import { type Dinero, fechaEn, sumarDias } from '@gesthor/dominio';

import { type Medio, medioEnFrase, TEXTO_MEDIO } from '@/compartido/dominio/medios-pago';
import { textoALas, textoDia } from '@/compartido/dominio/textos-tiempo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Diferencia, Motivo, RenglonArqueo, TurnoCaja } from '../dominio/caja';
import { conDiferencia } from '../dominio/diferencias';

const ZONA = 'America/Bogota';

/** «hoy a las 7:02 a. m.», «ayer a las…» o «el 22 de diciembre a las…». Ya termina en punto. */
export function textoCuando(instante: Date, ahora: number): string {
  const [dia, hoy] = [fechaEn(instante, ZONA), fechaEn(new Date(ahora), ZONA)];
  const cual =
    dia === hoy ? 'hoy' : dia === sumarDias(hoy, -1) ? 'ayer' : `el ${textoDia(dia, hoy)}`;
  // «a. m.» no se parte entre dos líneas.
  const hora = textoALas(instante.getTime()).replace(/\s([ap]\.)\s?m\./, '\u00a0$1\u00a0m.');
  return `${cual} a ${hora}`;
}

/** Dónde: «en efectivo», «en Nequi», «en transferencias». */
export const EN_MEDIO: Readonly<Record<Medio, string>> = {
  efectivo: 'en efectivo',
  tarjeta: 'en tarjeta',
  nequi: 'en Nequi',
  transferencia: 'en transferencias',
};
export const sinSigno = (valor: Dinero): Dinero => (valor.esNegativo() ? valor.negar() : valor);

/** «Faltaron $ 5.000 en efectivo». */
export const textoFalto = ({ medio, diferencia }: RenglonArqueo): string =>
  `${diferencia.esNegativo() ? 'Faltaron' : 'Sobraron'} ${textoDinero(sinSigno(diferencia))} ${EN_MEDIO[medio]}`;
/** «Efectivo: faltan $ 5.000». */
export const textoFalta = ({ medio, valor }: Diferencia): string =>
  `${TEXTO_MEDIO[medio]}: ${valor.esNegativo() ? 'faltan' : 'sobran'} ${textoDinero(sinSigno(valor))}`;

/** Cómo quedó un cierre, en pocas palabras. Los medios no se suman: lo que falta en uno no lo tapa otro. */
export function textoComoQuedo(arqueo: readonly RenglonArqueo[]): string {
  const [primera, ...otras] = conDiferencia(arqueo);
  if (!primera) return 'Cuadró';
  return otras.length === 0 ? textoFalto(primera) : `${otras.length + 1} diferencias`;
}

export const TEXTO_MOTIVO: Readonly<Record<Motivo, string>> = {
  'cambio-mal-dado': 'Se dio mal un cambio',
  'gasto-o-retiro': 'Se sacó para un gasto o un retiro',
  'por-confirmar': 'El pago aún no aparece',
  'medio-equivocado': 'Se anotó con otra forma de pago',
  'otro-turno': 'Es de otro turno',
  'sin-explicacion': 'No sé por qué',
};

export const nombreDe = ({ persona }: Pick<TurnoCaja, 'persona'>): string =>
  persona?.nombre ?? 'Alguien que ya no está en el equipo';

export const textoSeCompensan = ({
  falta,
  sobra,
}: {
  readonly falta: Medio;
  readonly sobra: Medio;
}): string =>
  `Lo que falta en ${medioEnFrase(falta)} es lo mismo que sobra en ${medioEnFrase(sobra)}. Quizá un pago se anotó con otra forma de pago.`;
