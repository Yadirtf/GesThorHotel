import type { Fecha } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type Preparacion, quedoEnDuda } from '../../dominio/llegada';
import { FalloLlegada } from './fallo-llegada';
import type { CheckIn } from './use-llegada';

/** Lo último que se mandó. Si quedó en duda y al volver a leer ya estaba, quedó. */
export function ComoQuedo({
  checkIn: { fallo, hecho, llegadaId },
  preparacion: { reserva, habitacion },
  hoy,
}: {
  readonly checkIn: CheckIn;
  readonly preparacion: Preparacion;
  readonly hoy: Fecha;
}) {
  const { llegada } = reserva;
  const quedo = llegada?.llegadaId === llegadaId;
  const enDuda = fallo !== null && quedoEnDuda(fallo.error);
  const registrada =
    hecho === 'registrar' || (enDuda && fallo.que === 'registrar' && quedo && reserva.huesped);
  if (llegada && registrada) {
    const quien = reserva.huesped ?? `La reserva ${reserva.numero}`;
    const titulo =
      reserva.salida < hoy
        ? `Anotamos que ${reserva.huesped ?? `la reserva ${reserva.numero}`} se alojó en la ${habitacion.numero}`
        : `${quien} ya está en la ${habitacion.numero}`;
    return (
      <ZonaEnfocada key={`${llegada.llegadaId}-${quien}`}>
        <Aviso tono="exito" titulo={titulo} />
      </ZonaEnfocada>
    );
  }
  if (!llegada && (hecho === 'deshacer' || (enDuda && fallo.que === 'deshacer'))) {
    return (
      <ZonaEnfocada key="deshecho">
        <Aviso tono="exito" titulo="Se deshizo el check-in">
          {reserva.salida < hoy
            ? 'La reserva queda sin check-in.'
            : 'La reserva vuelve a quedar por llegar.'}
        </Aviso>
      </ZonaEnfocada>
    );
  }
  // Al deshacer, lo que falle se dice en su pregunta.
  if (!fallo || fallo.que === 'deshacer') return null;
  if (fallo.error === 'deshecha' && llegada) return null;
  return (
    <ZonaEnfocada key={fallo.error}>
      <FalloLlegada {...fallo} />
    </ZonaEnfocada>
  );
}
