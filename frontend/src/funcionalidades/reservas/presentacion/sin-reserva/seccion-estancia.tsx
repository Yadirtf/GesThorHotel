import type { Fecha } from '@gesthor/dominio';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Contador } from '@/compartido/ui/contador';

import { hoyEnElHotel, MAXIMO_PERSONAS } from '../../dominio/estadia';
import { MAXIMO_NOCHES_SIN_RESERVA } from '../../dominio/sin-reserva';
import type { Recibir } from './use-recibir';

/** Cuántas noches y cuántos son. La entrada no se pregunta: es esta noche. */
export const SeccionEstancia = ({
  recibir: { recibido, cambiar, noche, salida },
}: {
  readonly recibir: Recibir;
}) => (
  <div className="space-y-3">
    <h2 className="font-titulo text-subtitulo font-semibold">¿Cuánto se queda?</h2>
    <Contador
      etiqueta="Noches"
      cantidad={recibido.noches}
      minimo={1}
      maximo={MAXIMO_NOCHES_SIN_RESERVA}
      alCambiar={(noches) => {
        cambiar({ noches });
      }}
    />
    <Contador
      etiqueta="Personas"
      cantidad={recibido.personas}
      minimo={1}
      maximo={MAXIMO_PERSONAS}
      alCambiar={(personas) => {
        cambiar({ personas });
      }}
    />
    <p aria-live="polite" className="text-texto-suave">
      {cuandoSale(noche, salida, hoyEnElHotel(), recibido.noches)}
    </p>
  </div>
);

/** De madrugada se cobra la noche que ya empezó: hay que decirlo antes de cobrar. */
export function cuandoSale(noche: Fecha, salida: string, hoy: Fecha, noches: number): string {
  const sale = `${salida === hoy ? 'hoy, ' : ''}${textoDiaSemana(salida, hoy)}`;
  if (noche === hoy) return `Sale el ${sale}.`;
  const desde = textoDiaSemana(noche, hoy);
  return noches === 1
    ? `Se cobra la noche del ${desde}: sale ${sale}.`
    : `Se cobra desde la noche del ${desde}. Sale el ${sale}.`;
}
