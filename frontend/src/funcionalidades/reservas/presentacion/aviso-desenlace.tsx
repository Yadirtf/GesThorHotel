import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { esIncierto } from '../dominio/cancelacion';
import type { EnvioCancelar } from '../dominio/envio-cancelar';
import type { Reserva } from '../dominio/reserva';
import { textoFalloCancelar } from './textos-cancelar';

/** Lo que se mandó y no tiene un sí: sobre la lista, cuando su pregunta ya se cerró. */
export function AvisoPorRevisar({
  envio: { reserva, error },
  conPin,
  alActualizar,
}: {
  readonly envio: EnvioCancelar;
  readonly conPin: boolean;
  readonly alActualizar: () => void;
}) {
  const dondeVerla = conPin
    ? 'Si ya no aparece, entra con tu contraseña para confirmarlo.'
    : 'Si no la ves, búscala por su número.';
  const { titulo, detalle } =
    error === null || esIncierto(error)
      ? {
          titulo: `Revisa la reserva ${reserva.numero}`,
          detalle: `No sabemos si quedó el cambio. Actualiza y mira si dice «Cancelada» o «No llegó». ${dondeVerla}`,
        }
      : textoFalloCancelar(error, reserva.numero);
  return (
    <Aviso tono="advertencia" titulo={titulo}>
      <p>{detalle}</p>
      <Boton variante="secundario" className="mt-3" onClick={alActualizar}>
        Actualizar la lista
      </Boton>
    </Aviso>
  );
}

/** Quedó cancelada, o anotado que no llegó. */
export function AvisoHecha({
  reserva: { numero, huesped, cancelacion },
}: {
  readonly reserva: Reserva;
}) {
  if (!cancelacion) return null;
  const { motivo, penalidad } = cancelacion;
  const cobro = penalidad.esCero()
    ? 'No se cobra nada.'
    : `Corresponde cobrar ${textoDinero(penalidad)}; queda en la cuenta de la reserva.`;
  return (
    <Aviso
      tono="exito"
      titulo={
        motivo === 'no-show' ? `Reserva ${numero}: no llegó` : `Cancelada la reserva ${numero}`
      }
    >
      <p>{huesped ? `${huesped}. ${cobro}` : cobro}</p>
      <p>La habitación quedó libre para vender.</p>
    </Aviso>
  );
}
