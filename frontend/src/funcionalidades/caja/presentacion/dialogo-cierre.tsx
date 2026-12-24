import { Dialogo } from '@/compartido/ui/dialogo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { TurnoCerrado } from '../dominio/caja';
import { ArqueoMedios } from './arqueo-medios';
import { nombreDe, textoCuando } from './textos-caja';

/** Un cierre con lo que se contó en cada medio. */
export function DialogoCierre({
  turno,
  ahora,
  alCerrar,
}: {
  readonly turno: TurnoCerrado;
  readonly ahora: number;
  readonly alCerrar: () => void;
}) {
  const { cerradaEn, cerradaPor, arqueo } = turno.cierre;
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={`Caja de ${nombreDe(turno)}`}
      descripcion={`Abierta ${textoCuando(turno.abiertaEn, ahora)} Cerrada ${textoCuando(cerradaEn, ahora)}`}
    >
      <ArqueoMedios arqueo={arqueo} />
      <p className="text-texto-suave">
        Empezó con {textoDinero(turno.base)} en efectivo.
        {cerradaPor ? ` La cerró ${cerradaPor.nombre ?? 'otra persona'}.` : ''}
      </p>
    </Dialogo>
  );
}
