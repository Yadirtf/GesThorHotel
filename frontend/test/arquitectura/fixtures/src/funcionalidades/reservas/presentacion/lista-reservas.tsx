import { Boton } from '../../../compartido/ui/boton';
import type { Reserva } from '../dominio/reserva';

export function ListaReservas({ reservas }: { readonly reservas: readonly Reserva[] }) {
  return <Boton>{reservas.length}</Boton>;
}
