import type { Reserva } from '@/funcionalidades/reservas';

import type { Traslados } from '../dominio/traslado';
import { DialogoAnular } from './dialogo-anular';
import { DialogoConsumo } from './dialogo-consumo';
import { DialogoDeshacer } from './dialogo-deshacer';
import { DialogoDevolucion } from './dialogo-devolucion';
import { DialogoDividir } from './dialogo-dividir';
import { DialogoPago } from './dialogo-pago';
import { DialogoPasar } from './dialogo-pasar';
import { DialogoReabrir } from './dialogo-reabrir';
import { DialogoSalirAntes } from './dialogo-salir-antes';
import type { Acciones } from './use-acciones';

/** El de lo que se está haciendo: uno a la vez. */
export function Dialogos({
  acciones: {
    consumo,
    pago,
    devolucion,
    anular,
    dividir,
    porAnular,
    deAntes,
    reabrir,
    antes,
    ...empresa
  },
  traslados,
  autoriza,
  anticipo,
  reserva,
  ...resto
}: Pick<Parameters<typeof DialogoPago>[0], 'folio' | 'deQuien'> & {
  readonly acciones: Acciones;
  readonly reserva: Reserva;
  readonly traslados: Traslados | null;
  readonly autoriza: boolean;
  readonly anticipo: boolean;
}) {
  const de = { ...resto, reservaId: reserva.reservaId };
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
      <DeLaSalida {...{ antes, reabrir, reserva }} devuelve={autoriza} {...resto} />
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

function DeLaSalida({
  antes,
  reabrir,
  reserva,
  devuelve,
  ...de
}: Pick<Acciones, 'antes' | 'reabrir'> &
  Pick<Parameters<typeof DialogoPago>[0], 'folio' | 'deQuien'> & {
    readonly reserva: Reserva;
    readonly devuelve: boolean;
  }) {
  // Si otra persona lo cambia con la pregunta abierta, se responde por el que se preguntó.
  const salidaId = reabrir.intento?.pedido.movimientoId ?? de.folio.cierre?.salidaId;
  return (
    <>
      {antes.abierto ? (
        <DialogoSalirAntes
          anotar={antes}
          devuelve={devuelve}
          reservaId={reserva.reservaId}
          {...de}
        />
      ) : null}
      {reabrir.abierto && salidaId ? (
        <DialogoReabrir anotar={reabrir} {...{ salidaId, reserva }} {...de} />
      ) : null}
    </>
  );
}
