import type { Politicas } from './politicas';

/** «15:00» → «3:00 p. m.». */
export function textoHora(hora: string): string {
  const numero = Number(hora.slice(0, 2));
  if (numero === 0) return '12:00 de la noche';
  if (numero === 12) return '12:00 del día';
  return numero < 12 ? `${numero}:00 a. m.` : `${numero - 12}:00 p. m.`;
}

const aLa = (hora: string): string =>
  `${/^(?:01|13):/.test(hora) ? 'la' : 'las'} ${textoHora(hora)}`;

function fraseCancelacion({ diasCancelacionGratis: dias, horaEntrada }: Politicas): string {
  if (dias === null) return 'Puedes cancelar sin costo.';
  const dia = dias === 0 ? ' del día' : dias === 1 ? ' del día anterior' : `, ${dias} días antes`;
  const llegada = dias === 1 ? 'a tu llegada' : 'de tu llegada';
  return `Cancelas gratis hasta ${aLa(horaEntrada)}${dia} ${llegada}. Si cancelas después o no llegas, se cobra el 20\u00a0% del valor total de la reserva.`;
}

/** Lo que se le dice al huésped, una frase por tema. */
export const frasesPoliticas = (p: Politicas): readonly string[] => [
  `Puedes llegar desde ${aLa(p.horaEntrada)} y la salida es hasta ${aLa(p.horaSalida)}.`,
  fraseCancelacion(p),
  p.recibeNinos
    ? 'Recibimos niños; cada uno cuenta como una persona en el precio.'
    : 'No recibimos niños.',
  p.recibeMascotas
    ? 'Recibimos mascotas.'
    : 'No recibimos mascotas. Los perros guía y de asistencia sí pueden entrar.',
];
