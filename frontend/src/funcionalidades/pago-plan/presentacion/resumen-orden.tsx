import { CATALOGO_VIGENTE } from '@gesthor/catalogo';

import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Orden } from '../dominio/orden';
import { Linea, SedesContratadas, type SedesHotel } from './detalle-contratado';

/** Lo que se contrató y cuánto vale, como quedó guardado. */
export function ResumenOrden({
  orden: { planNombre, sedes, subtotal, iva, total, estado },
  hotel,
}: {
  readonly orden: Orden;
  readonly hotel: SedesHotel;
}) {
  return (
    <Tarjeta aria-labelledby="plan-contratado" className="space-y-4">
      <h2 id="plan-contratado" className="font-titulo text-subtitulo font-semibold">
        Plan {planNombre}
      </h2>
      <SedesContratadas sedes={sedes} hotel={hotel} />
      <dl className="space-y-1 border-t border-borde pt-3">
        <Linea nombre="Subtotal" valor={textoDinero(subtotal)} />
        <Linea
          nombre={CATALOGO_VIGENTE.ivaConfirmado ? 'IVA' : 'IVA (por confirmar)'}
          valor={textoDinero(iva)}
        />
        <Linea
          nombre={estado === 'pagada' ? 'Total de un mes' : 'Total del plan por un mes'}
          valor={textoDinero(total)}
          className="pt-2 text-subtitulo font-semibold"
        />
      </dl>
    </Tarjeta>
  );
}
