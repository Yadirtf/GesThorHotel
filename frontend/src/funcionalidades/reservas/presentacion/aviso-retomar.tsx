import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Borrador } from '../dominio/borrador';
import type { TipoOfrecible } from '../dominio/cotizacion';
import { textoRechazo } from './textos-precio';

/** Por qué se está otra vez aquí: la anterior no quedó, o se había dejado a medias. */
export function AvisoRetomar({
  rechazo,
  retomado,
  elegido,
  alEmpezarDeNuevo,
}: {
  readonly rechazo: Borrador['rechazo'];
  readonly retomado: boolean;
  readonly elegido: TipoOfrecible | null;
  readonly alEmpezarDeNuevo: () => void;
}) {
  const deNuevo = (
    <Boton variante="secundario" className="mt-3" onClick={alEmpezarDeNuevo}>
      Empezar de nuevo
    </Boton>
  );
  if (rechazo) {
    const { titulo, detalle } = textoRechazo(rechazo.motivo, rechazo.tipo);
    const cual =
      rechazo.motivo === 'precio-cambio' && elegido && !elegido.total.esIgualA(rechazo.total)
        ? `Antes ${textoDinero(rechazo.total)}, ahora ${textoDinero(elegido.total)}. `
        : rechazo.motivo === 'compania-no-disponible' && rechazo.compania
          ? `Era ${rechazo.compania}. `
          : '';
    return (
      <ZonaEnfocada>
        <Aviso tono="advertencia" titulo={titulo}>
          <p>
            {cual}
            {detalle}
          </p>
          {deNuevo}
        </Aviso>
      </ZonaEnfocada>
    );
  }
  return retomado ? (
    <Aviso tono="info" titulo="Seguimos donde ibas">
      <p>Revisa que sea la misma reserva.</p>
      {deNuevo}
    </Aviso>
  ) : null;
}
