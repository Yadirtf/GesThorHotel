import type { Medio } from '@/compartido/dominio/medios-pago';

import type { Diferencia, DiferenciaExplicada, Motivo, RenglonArqueo } from './caja';

export type MotivosElegidos = Readonly<Partial<Record<Medio, Motivo>>>;

const FALTA_EFECTIVO: readonly Motivo[] = [
  'cambio-mal-dado',
  'gasto-o-retiro',
  'medio-equivocado',
  'otro-turno',
  'sin-explicacion',
];
const SOBRA_EFECTIVO = FALTA_EFECTIVO.filter((motivo) => motivo !== 'gasto-o-retiro');
const FALTA_OTRO: readonly Motivo[] = [
  'por-confirmar',
  'medio-equivocado',
  'otro-turno',
  'sin-explicacion',
];
const SOBRA_OTRO = FALTA_OTRO.filter((motivo) => motivo !== 'por-confirmar');

/** Solo los que pueden explicar esa diferencia. */
export function motivosPara({ medio, valor }: Diferencia): readonly Motivo[] {
  if (medio === 'efectivo') return valor.esNegativo() ? FALTA_EFECTIVO : SOBRA_EFECTIVO;
  return valor.esNegativo() ? FALTA_OTRO : SOBRA_OTRO;
}

const sigueIgual = (antes: readonly Diferencia[], { medio, valor }: Diferencia): boolean =>
  antes.some((otra) => otra.medio === medio && otra.valor.esIgualA(valor));
export const sonIguales = (unas: readonly Diferencia[], otras: readonly Diferencia[]): boolean =>
  unas.length === otras.length && otras.every((una) => sigueIgual(unas, una));

/** Al volver a comparar, el motivo solo vale para lo que no cambió. */
export const conservar = (
  elegidos: MotivosElegidos,
  antes: readonly Diferencia[],
  ahora: readonly Diferencia[],
): MotivosElegidos =>
  Object.fromEntries(
    ahora.flatMap((una) => {
      const motivo = elegidos[una.medio];
      return motivo && sigueIgual(antes, una) ? [[una.medio, motivo]] : [];
    }),
  );

/** null: falta alguno por explicar. */
export function explicar(
  diferencias: readonly Diferencia[],
  elegidos: MotivosElegidos,
): readonly DiferenciaExplicada[] | null {
  const explicadas = diferencias.flatMap((una) => {
    const motivo = elegidos[una.medio];
    return motivo ? [{ ...una, motivo }] : [];
  });
  return explicadas.length === diferencias.length ? explicadas : null;
}

/** Falta en un medio justo lo que sobra en otro: casi siempre un pago anotado con otra forma. */
export function seCompensan(
  diferencias: readonly Diferencia[],
): { readonly falta: Medio; readonly sobra: Medio } | null {
  for (const una of diferencias.filter(({ valor }) => valor.esNegativo())) {
    const otra = diferencias.find(({ valor }) => valor.esIgualA(una.valor.negar()));
    if (otra) return { falta: una.medio, sobra: otra.medio };
  }
  return null;
}

export const conDiferencia = (arqueo: readonly RenglonArqueo[]): readonly RenglonArqueo[] =>
  arqueo.filter(({ diferencia }) => !diferencia.esCero());
