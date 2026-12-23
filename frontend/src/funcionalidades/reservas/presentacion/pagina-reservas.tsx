import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useEffect, useState } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { vistaDe } from '../dominio/bandeja';
import { seCambia, seVeEnCalendario } from '../dominio/cambio';
import type { Pregunta } from '../dominio/envio-cancelar';
import { hoyEnElHotel } from '../dominio/estadia';
import type { Reserva } from '../dominio/reserva';
import { AvisoHecha, AvisoPorRevisar } from './aviso-desenlace';
import { AvisoEnvio } from './aviso-envio';
import { BuscarReserva } from './buscar-reserva';
import { DialogoCancelar } from './dialogo-cancelar';
import { FichaReserva } from './ficha-reserva';
import { UltimasReservas } from './ultimas-reservas';
import { useBandeja } from './use-bandeja';
import { useCancelar } from './use-cancelar';
import { useRetomar } from './use-nueva-reserva';

export interface PropiedadesPaginaReservas {
  readonly sede: AccesoListo['sede'];
  /** Con PIN no se ven las que ya terminaron ni se cancela sin cobro. */
  readonly conPin: boolean;
  /** La que se eligió en el buscador de la barra; `vez` cambia aunque se elija la misma. */
  readonly buscada: { readonly numero: number; readonly vez: string } | null;
  readonly enlaceNueva: (texto: string) => ReactNode;
  /** null si quien mira no atiende las cuentas. */
  readonly enlaceCuenta: (reserva: Reserva) => ReactNode;
  /** A sus días en el calendario: ahí se cambia de habitación o de fechas. */
  readonly enlaceCalendario: (entrada: Fecha, numero: number, texto: string) => ReactNode;
  readonly alRetomar: () => void;
}

const sePuedeMover = (reserva: Reserva, hoy: Fecha, conPin: boolean): boolean =>
  reserva.cancelacion === null && seCambia(reserva, hoy) && seVeEnCalendario(reserva, hoy, conPin);

/** Las últimas reservas creadas, buscar una y cancelarla; arriba, cómo va la que se acaba de pedir. */
export function PaginaReservas({
  sede: { sedeId, nombre },
  conPin,
  buscada,
  enlaceNueva,
  enlaceCuenta,
  enlaceCalendario,
  alRetomar,
}: PropiedadesPaginaReservas) {
  const [hoy] = useState(hoyEnElHotel);
  const cancelar = useCancelar(sedeId);
  const { olvidarConfirmadas } = useBandeja(sedeId);
  const { pregunta } = cancelar;
  const abrir = (nueva: Pregunta) => {
    // «Quedó la reserva» no puede seguir a la vista encima de la misma cancelada.
    olvidarConfirmadas();
    cancelar.abrir(nueva);
  };
  const ficha = (reserva: Reserva) => (
    <FichaReserva
      key={reserva.reservaId}
      reserva={reserva}
      hoy={hoy}
      enlaceCuenta={enlaceCuenta(reserva)}
      enlaceCalendario={
        sePuedeMover(reserva, hoy, conPin)
          ? enlaceCalendario(reserva.entrada, reserva.numero, 'Cambiar habitación o fechas')
          : null
      }
      alPedir={abrir}
    />
  );
  return (
    <>
      <EncabezadoPagina
        antetitulo={nombre}
        titulo="Reservas"
        descripcion="Las últimas que se han hecho."
        acciones={enlaceNueva('Crear una reserva')}
      />
      <Envios sedeId={sedeId} hoy={hoy} alRetomar={alRetomar} />
      <Desenlaces cancelar={cancelar} conPin={conPin} />
      <BuscarReserva
        key={buscada?.vez}
        inicial={buscada?.numero ?? null}
        sedeId={sedeId}
        conPin={conPin}
        ficha={ficha}
        alBuscar={cancelar.olvidarHecha}
      >
        <UltimasReservas sedeId={sedeId} ficha={ficha} enlaceNueva={enlaceNueva} />
      </BuscarReserva>
      {pregunta ? (
        <DialogoCancelar
          key={`${pregunta.reserva.reservaId}-${pregunta.accion}`}
          {...{ pregunta, cancelar, sedeId, hoy, conPin }}
        />
      ) : null}
    </>
  );
}

/** Cómo terminó lo que se canceló, o qué quedó sin saberse. */
function Desenlaces({
  cancelar: { porRevisar, hecha, actualizar },
  conPin,
}: {
  readonly cancelar: ReturnType<typeof useCancelar>;
  readonly conPin: boolean;
}) {
  return (
    <>
      {porRevisar.map((envio) => (
        <ZonaEnfocada key={`${envio.reserva.reservaId}-${envio.error ?? ''}`}>
          <AvisoPorRevisar envio={envio} conPin={conPin} alActualizar={actualizar} />
        </ZonaEnfocada>
      ))}
      {hecha ? (
        <ZonaEnfocada key={hecha.reservaId}>
          <AvisoHecha reserva={hecha} />
        </ZonaEnfocada>
      ) : null}
    </>
  );
}

function Envios({
  sedeId,
  hoy,
  alRetomar,
}: {
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly alRetomar: () => void;
}) {
  const { envios, quitar, reintentar, olvidarConfirmadas } = useBandeja(sedeId);
  const { retomar, hayOtra } = useRetomar(sedeId);
  // Al salir de aquí, la que quedó ya se vio.
  useEffect(() => olvidarConfirmadas, [olvidarConfirmadas]);
  return envios.toReversed().map((envio) => (
    // Cada cambio de estado se anuncia; un reintento no cambia lo que se ve.
    <ZonaEnfocada key={`${envio.pedido.reservaId}-${vistaDe(envio)}`}>
      <AvisoEnvio
        envio={envio}
        hoy={hoy}
        hayOtra={hayOtra}
        alReintentar={reintentar}
        alRetomar={() => {
          retomar(envio);
          alRetomar();
        }}
        alDescartar={() => {
          quitar(envio.pedido.reservaId);
        }}
      />
    </ZonaEnfocada>
  ));
}
