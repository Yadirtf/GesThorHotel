import type { Traslados } from '../dominio/traslado';
import { DialogoAnular } from './dialogo-anular';
import { DialogoConsumo } from './dialogo-consumo';
import { DialogoDeshacer } from './dialogo-deshacer';
import { DialogoDevolucion } from './dialogo-devolucion';
import { DialogoDividir } from './dialogo-dividir';
import { DialogoPago } from './dialogo-pago';
import { DialogoPasar } from './dialogo-pasar';
import type { Acciones } from './use-acciones';

/** El de lo que se está haciendo: uno a la vez. */
export function Dialogos({
  acciones: { consumo, pago, devolucion, anular, dividir, porAnular, deAntes, ...empresa },
  traslados,
  autoriza,
  anticipo,
  ...de
}: Pick<Parameters<typeof DialogoPago>[0], 'folio' | 'reservaId' | 'deQuien'> & {
  readonly acciones: Acciones;
  readonly traslados: Traslados | null;
  readonly autoriza: boolean;
  readonly anticipo: boolean;
}) {
  return (
    <>
      {consumo.abierto ? (
        <DialogoConsumo anotar={consumo} concepto={deAntes?.concepto ?? ''} {...de} />
      ) : null}
      {pago.abierto ? <DialogoPago anotar={pago} {...{ deAntes, anticipo }} {...de} /> : null}
      {devolucion.abierto ? (
        <DialogoDevolucion anotar={devolucion} {...{ deAntes }} {...de} />
      ) : null}
      {dividir.abierto ? <DialogoDividir anotar={dividir} {...de} /> : null}
      {empresa.pasar.abierto && traslados ? (
        <DialogoPasar anotar={empresa.pasar} elige={autoriza} {...{ traslados }} {...de} />
      ) : null}
      {empresa.deshacer.abierto && empresa.porDeshacer ? (
        <DialogoDeshacer
          key={empresa.porDeshacer.id}
          anotar={empresa.deshacer}
          traslado={empresa.porDeshacer}
          {...de}
        />
      ) : null}
      {anular.abierto && porAnular ? (
        <DialogoAnular
          key={porAnular.id}
          anotar={anular}
          movimiento={porAnular}
          autoriza={autoriza}
          {...de}
        />
      ) : null}
    </>
  );
}
