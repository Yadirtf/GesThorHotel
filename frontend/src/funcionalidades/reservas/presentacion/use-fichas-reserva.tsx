import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { seCambia, seVeEnCalendario } from '../dominio/cambio';
import type { Pregunta } from '../dominio/envio-cancelar';
import { hoyEnElHotel } from '../dominio/estadia';
import { type PasoDeCheckIn, pasoDeCheckIn } from '../dominio/llegada';
import type { Estadia, Reserva } from '../dominio/reserva';
import { AvisoHecha, AvisoPorRevisar } from './aviso-desenlace';
import { DialogoCancelar } from './dialogo-cancelar';
import { FichaReserva } from './ficha-reserva';
import { useCancelar } from './use-cancelar';

export interface EnlacesDeFicha {
  /** «Sin anticipo», si le falta y quien mira atiende las cuentas. */
  readonly marca?: (reserva: Reserva) => ReactNode;
  /** null si quien mira no atiende las cuentas. */
  readonly enlaceCuenta: (reserva: Reserva) => ReactNode;
  /** Hacer su check-in, ver el que ya tiene, o su hoja si ya se fue. */
  readonly enlaceCheckIn: (reserva: Reserva, paso: PasoDeCheckIn) => ReactNode;
  /** A sus días en el calendario: ahí se cambia de habitación o de fechas. */
  readonly enlaceCalendario: (entrada: Fecha, numero: number, texto: string) => ReactNode;
}

const sePuedeMover = (reserva: Reserva, hoy: Fecha, conPin: boolean): boolean =>
  reserva.cancelacion === null &&
  reserva.cierre === null &&
  seCambia(reserva, hoy) &&
  seVeEnCalendario(reserva, hoy, conPin);

function elCheckIn(
  reserva: Reserva,
  hoy: Fecha,
  conPin: boolean,
  enlace: EnlacesDeFicha['enlaceCheckIn'],
): ReactNode {
  const paso = pasoDeCheckIn(reserva, hoy);
  // Con PIN no se ven las que ya terminaron.
  const conContrasena = paso === 'hoja' || paso === 'olvidada';
  return paso && !(conPin && conContrasena) ? enlace(reserva, paso) : null;
}

/** Las fichas de reservas de una lista, con cancelarlas ahí mismo y cómo terminó. */
export function useFichasReserva({
  sedeId,
  conPin,
  marca,
  enlaceCuenta,
  enlaceCheckIn,
  enlaceCalendario,
  enlaceGrupo = null,
  fechasDelGrupo = null,
  alAbrir,
}: EnlacesDeFicha & {
  readonly sedeId: string;
  readonly conPin: boolean;
  /** null: ya se está viendo el grupo, y cada ficha se nombra por su número. */
  readonly enlaceGrupo?: ((grupo: NonNullable<Reserva['grupo']>) => ReactNode) | null;
  readonly fechasDelGrupo?: Estadia | null;
  /** Al preguntar por una: lo que se anunciaba ya no es noticia. */
  readonly alAbrir: () => void;
}) {
  const [hoy] = useState(hoyEnElHotel);
  const cancelar = useCancelar(sedeId);
  const { pregunta } = cancelar;
  const abrir = (nueva: Pregunta) => {
    alAbrir();
    cancelar.abrir(nueva);
  };
  return {
    hoy,
    olvidarHecha: cancelar.olvidarHecha,
    ficha: (reserva: Reserva) => (
      <FichaReserva
        key={reserva.reservaId}
        reserva={reserva}
        hoy={hoy}
        porNumero={enlaceGrupo === null}
        fechasDelGrupo={fechasDelGrupo}
        marca={marca?.(reserva)}
        enlaceGrupo={reserva.grupo && enlaceGrupo ? enlaceGrupo(reserva.grupo) : null}
        enlaceCheckIn={elCheckIn(reserva, hoy, conPin, enlaceCheckIn)}
        enlaceCuenta={enlaceCuenta(reserva)}
        enlaceCalendario={
          sePuedeMover(reserva, hoy, conPin)
            ? enlaceCalendario(
                reserva.entrada,
                reserva.numero,
                reserva.llegada ? 'Alargar la estadía' : 'Cambiar habitación o fechas',
              )
            : null
        }
        alPedir={abrir}
      />
    ),
    desenlaces: <Desenlaces cancelar={cancelar} conPin={conPin} />,
    dialogo: pregunta ? (
      <DialogoCancelar
        key={`${pregunta.reserva.reservaId}-${pregunta.accion}`}
        {...{ pregunta, cancelar, sedeId, hoy, conPin }}
      />
    ) : null,
  };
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
