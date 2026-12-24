import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';

import { hoyEnElHotel } from '../../dominio/estadia';
import type { HojaDeLlegada } from '../../dominio/hoja';

/** Lo que dice la hoja, igual al firmarla que al verla después. */
export function DatosHoja({ hoja }: { readonly hoja: HojaDeLlegada }) {
  const hoy = hoyEnElHotel();
  const datos = [
    ['Huésped', hoja.huesped],
    ['Habitación', hoja.habitacion],
    ['Llegada', textoDiaSemana(hoja.llegada, hoy)],
    ['Salida', textoDiaSemana(hoja.salida, hoy)],
  ] as const;
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-x-4 gap-y-3">
        {datos.map(([que, valor]) => (
          <div key={que}>
            <dt className="text-detalle text-texto-suave">{que}</dt>
            <dd className="font-semibold break-words">{valor}</dd>
          </div>
        ))}
      </dl>
      <p className="break-words">{hoja.texto}</p>
    </div>
  );
}
