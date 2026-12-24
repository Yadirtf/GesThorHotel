import { type Fecha, leerFecha } from '@gesthor/dominio';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Campo } from '@/compartido/ui/campo';

import { errorPlazo } from '../../dominio/apartadas';

/** El último día en que siguen apartadas, y qué pasa después. */
export function CampoHasta({
  valor,
  entrada,
  hoy,
  error,
  alCambiar,
  alSalir,
}: {
  readonly valor: string;
  readonly entrada: Fecha | null;
  readonly hoy: Fecha;
  readonly error: string | undefined;
  readonly alCambiar: (hasta: string) => void;
  readonly alSalir: () => void;
}) {
  const hasta = leerFecha(valor);
  const sirve = hasta && entrada && errorPlazo(valor, entrada, hoy) === null;
  return (
    <Campo
      type="date"
      etiqueta="Apartadas hasta"
      aria-required
      min={hoy}
      max={entrada ?? undefined}
      value={valor}
      error={error}
      ayudaViva
      onBlur={alSalir}
      ayuda={
        sirve
          ? `Todo el ${hasta === hoy ? 'día de hoy' : textoDiaSemana(hasta, hoy)}. Después vuelven solas a la venta.`
          : 'Puede ser hasta el día en que llegan.'
      }
      onChange={(e) => {
        alCambiar(e.target.value);
      }}
    />
  );
}
