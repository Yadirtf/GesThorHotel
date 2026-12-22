import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Reserva } from '../dominio/reserva';
import { textoFalloCancelar } from './textos-cancelar';
import type { Desenlace } from './use-cancelar';

/** Cómo terminó: sobre la lista, donde se ve al cerrarse la pregunta. */
export function AvisoDesenlace({
  desenlace,
  alActualizar,
}: {
  readonly desenlace: Desenlace;
  readonly alActualizar: () => void;
}) {
  const { numero } = desenlace.reserva;
  if (desenlace.fase === 'quedo') return <Quedo reserva={desenlace.reserva} />;
  const noQuedo = desenlace.fase === 'no-quedo';
  const { titulo, detalle } = noQuedo
    ? textoFalloCancelar(desenlace.error, numero)
    : { titulo: `Revisa la reserva ${numero}`, detalle: 'No sabemos si quedó el cambio.' };
  return (
    <Aviso tono="advertencia" titulo={titulo}>
      <p>{detalle}</p>
      <Boton variante="secundario" className="mt-3" onClick={alActualizar}>
        Actualizar la lista
      </Boton>
    </Aviso>
  );
}

function Quedo({ reserva: { numero, huesped, cancelacion } }: { readonly reserva: Reserva }) {
  if (!cancelacion) return null;
  const { motivo, penalidad } = cancelacion;
  const cobro = penalidad.esCero()
    ? 'No se cobra nada.'
    : `Corresponde cobrar ${textoDinero(penalidad)}; queda anotado en la reserva.`;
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
