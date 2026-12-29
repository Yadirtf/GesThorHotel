import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { hoyEnElHotel, pasoDeCheckIn, type Reserva } from '@/funcionalidades/reservas';

import { estaDividida } from '../dominio/cuentas';
import { conSaldoAFavor, debe, type Folio } from '../dominio/folio';
import type { FaltaParaSalir } from '../dominio/salida';
import { saleElMismoDia } from '../dominio/salir-antes';

/** Qué falta para el check-out, dicho antes de intentarlo (#102). */
export function ParaSalir({
  falta,
  folio,
  reserva,
  seRegistra,
}: {
  readonly falta: FaltaParaSalir | null;
  readonly folio: Folio;
  readonly reserva: Reserva;
  /** Quien mira puede hacer el check-in que falta. */
  readonly seRegistra: boolean;
}) {
  if (!falta) return null;
  const hoy = hoyEnElHotel();
  const enCero = !debe(folio) && conSaldoAFavor(folio).length === 0;
  const textos: Readonly<Record<FaltaParaSalir, string>> = {
    llegada: seRegistra
      ? enCero
        ? 'Falta el check-in. Regístralo para poder hacer el check-out.'
        : 'Cuando la cuenta quede en cero, podrás registrar el check-in que falta.'
      : pasoDeCheckIn(reserva, hoy) === 'olvidada'
        ? 'Falta el check-in. Entra con tu contraseña para anotar que se alojó.'
        : 'Terminó sin check-in hace más de 7 días: ya no se puede hacer el check-out.',
    dia: saleElMismoDia(folio, reserva.salida, hoy)
      ? enCero
        ? 'Llegó hoy y paga esta noche. Si se va hoy, revisa antes si falta algún consumo: después del check-out los cargos no cambian.'
        : 'Llegó hoy y paga esta noche. Si se va hoy, podrás hacer el check-out cuando la cuenta quede en cero.'
      : `Hoy no es su día de salida: es el ${textoDiaSemana(reserva.salida, hoy)}.`,
    pagar: estaDividida(folio)
      ? 'Para el check-out, cada cuenta debe quedar en cero.'
      : 'Cuando no falte nada por pagar, podrás hacer el check-out.',
    devolver: 'Cuando devuelvas lo que tiene a favor, podrás hacer el check-out.',
    nada: folio.admiteConsumos
      ? 'Revisa si falta algún consumo: después del check-out los cargos no cambian.'
      : 'Ya no se pueden agregar consumos. Después del check-out los cargos no cambian.',
  };
  return <p className="text-detalle text-texto-suave">{textos[falta]}</p>;
}
