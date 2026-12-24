import { Aviso } from '@/compartido/ui/aviso';

import { type ErrorLlegada, quedoEnDuda } from '../../dominio/llegada';
import { textoFalloLlegada } from './textos-llegada';

/** Qué pasó con lo que se mandó. */
export function FalloLlegada({
  que,
  error,
}: {
  readonly que: 'registrar' | 'deshacer';
  readonly error: ErrorLlegada;
}) {
  if (quedoEnDuda(error)) {
    return (
      <Aviso
        tono="advertencia"
        titulo={
          que === 'registrar' ? 'No sabemos si quedó el check-in' : 'No sabemos si se deshizo'
        }
      >
        No lo des por hecho todavía. Reintentar no lo hace dos veces.
      </Aviso>
    );
  }
  const { titulo, detalle } = textoFalloLlegada(error);
  return (
    <Aviso tono="advertencia" titulo={titulo}>
      {detalle}
    </Aviso>
  );
}
