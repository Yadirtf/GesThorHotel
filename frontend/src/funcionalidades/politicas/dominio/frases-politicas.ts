import { conArticulo } from '@/compartido/dominio/textos-tiempo';

import type { Politicas } from './politicas';

function fraseCancelacion({ diasCancelacionGratis: dias, horaEntrada }: Politicas): string {
  if (dias === null) return 'Puedes cancelar sin costo.';
  const dia = dias === 0 ? ' del día' : dias === 1 ? ' del día anterior' : `, ${dias} días antes`;
  const llegada = dias === 1 ? 'a tu llegada' : 'de tu llegada';
  return `Cancelas gratis hasta ${conArticulo(horaEntrada)}${dia} ${llegada}. Si cancelas después o no llegas, se cobra el 20\u00a0% del valor total de la reserva.`;
}

export interface NoReembolsable {
  /** Reserva con la anticipación que da derecho a arrepentirse (Ley 1480 de 2011, art. 47). */
  readonly conRetracto: boolean;
}
const frasesNoReembolsable = ({ conRetracto }: NoReembolsable): readonly string[] => [
  'Esta tarifa no es reembolsable: si cancelas o no llegas, se cobra el 20\u00a0% del valor total de la reserva, aunque avises con tiempo.',
  ...(conRetracto
    ? [
        'Si te arrepientes en los 5 días hábiles siguientes a reservar, antes de tu llegada, no se cobra nada.',
      ]
    : []),
];

/** Lo que se le dice al huésped, una frase por tema. */
export const frasesPoliticas = (
  p: Politicas,
  noReembolsable: NoReembolsable | null = null,
): readonly string[] => [
  `Puedes llegar desde ${conArticulo(p.horaEntrada)} y la salida es hasta ${conArticulo(p.horaSalida)}.`,
  ...(noReembolsable ? frasesNoReembolsable(noReembolsable) : [fraseCancelacion(p)]),
  p.recibeNinos
    ? 'Recibimos niños; cada uno cuenta como una persona en el precio.'
    : 'No recibimos niños.',
  p.recibeMascotas
    ? 'Recibimos mascotas.'
    : 'No recibimos mascotas. Los perros guía y de asistencia sí pueden entrar.',
];
