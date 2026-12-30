import type { Fecha } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';

import { type AvisoModulo, nombreModulo } from '../dominio/aviso-modulo';

/** «Tu prueba de Lavandería en Centro termina el 28 de diciembre». */
export function textoAviso(
  { modulo, origen, tipo, ultimoDia }: AvisoModulo,
  sede: string | null,
  hoy: Fecha,
): string {
  const que = `${origen === 'prueba' ? 'Tu prueba' : 'Tu regalo'} de ${nombreModulo(modulo)}${sede ? ` en ${sede}` : ''}`;
  if (tipo === 'vencido') return `${que} terminó el ${textoDia(ultimoDia, hoy)}`;
  return ultimoDia === hoy ? `${que} termina hoy` : `${que} termina el ${textoDia(ultimoDia, hoy)}`;
}
