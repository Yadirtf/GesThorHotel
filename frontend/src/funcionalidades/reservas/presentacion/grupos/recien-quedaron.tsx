import { textoHabitaciones } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';

import type { GrupoCompleto } from '../../dominio/grupo';
import { textoNumeros } from './textos-grupo';

/** Lo que se acaba de vender, con el número que se le da a quien llamó. */
export function Quedaron({
  grupo,
  recien,
}: {
  readonly grupo: GrupoCompleto;
  readonly recien: readonly { readonly numero: number }[];
}) {
  const [primera] = recien;
  if (!primera) return null;
  return (
    <Aviso
      tono="exito"
      titulo={
        recien.length === 1
          ? `Quedó 1 habitación, reserva ${primera.numero}`
          : `Quedaron ${textoHabitaciones(recien.length)}, reservas ${textoNumeros(recien)}`
      }
    >
      <p className="font-medium">
        {grupo.responsable
          ? `Dale también el número: ${primera.numero}.`
          : `Dale el número ${primera.numero}. Con él encontrarán el grupo.`}
      </p>
    </Aviso>
  );
}
