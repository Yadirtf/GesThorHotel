import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { puedeCambiarDeHabitacion } from '../../dominio/cambio-habitacion';
import { type Preparacion, quienDeshace } from '../../dominio/llegada';
import type { Reserva } from '../../dominio/reserva';
import { SeccionHoja } from '../hoja/seccion-hoja';
import { DialogoDeshacer } from './dialogo-deshacer';
import { FaltaElHuesped } from './falta-el-huesped';
import type { EnlacesDeHuesped } from './por-llegar';
import type { CheckIn } from './use-llegada';

interface PropiedadesYaAlojado extends EnlacesDeHuesped {
  readonly preparacion: Preparacion;
  readonly llegada: NonNullable<Reserva['llegada']>;
  readonly leidaEn: number;
  readonly checkIn: CheckIn;
  readonly conPin: boolean;
  /** Lo deshace aunque ya haya pasado una hora. */
  readonly autoriza: boolean;
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly releer: () => Promise<void>;
  readonly alPrestar: (prestado: boolean) => void;
  readonly enlaceCuenta: ReactNode;
  /** Pasarlo a otra habitación (#103). */
  readonly enlaceHabitacion: ReactNode;
}

/** Ya tiene la llave: su cuenta, quién es si faltó decirlo, y deshacerlo si fue un error. */
export function YaAlojado({
  preparacion: { reserva, version, habitacion, huespedId },
  llegada,
  leidaEn,
  checkIn,
  conPin,
  autoriza,
  sedeId,
  hoy,
  releer,
  alPrestar,
  enlaceCuenta,
  enlaceHabitacion,
  ...enlaces
}: PropiedadesYaAlojado) {
  const quien = quienDeshace(reserva, llegada, leidaEn, autoriza);
  const { salida } = reserva;
  const yaSalio = reserva.cierre !== null;
  const cambia = puedeCambiarDeHabitacion({ alojado: true, yaSalio, salida }, hoy);
  const termino = yaSalio || salida < hoy;
  return (
    <div className="space-y-6">
      <Donde
        numero={habitacion.numero}
        impide={quien === 'nadie' ? null : porQueNoDeshace(conPin, quien === 'quien-mira')}
        {...{ reserva, hoy, enlaceCuenta }}
        enlaceHabitacion={cambia ? enlaceHabitacion : null}
        deshacer={
          quien === 'nadie' ? null : (
            <Deshacer
              {...{ checkIn, reserva }}
              llegadaId={llegada.llegadaId}
              numero={habitacion.numero}
            />
          )
        }
      />
      {huespedId === null && reserva.huesped === null && !termino ? (
        <FaltaElHuesped
          {...enlaces}
          enviando={checkIn.enviando}
          alGuardar={(huesped) =>
            void checkIn.completar(llegada.llegadaId, huesped.huespedId, version)
          }
        />
      ) : null}
      <SeccionHoja
        {...{ huespedId, conPin, alPrestar, releer, ...enlaces }}
        cual={{ sedeId, reservaId: reserva.reservaId, llegadaId: llegada.llegadaId, version }}
      />
    </div>
  );
}

function porQueNoDeshace(conPin: boolean, aTiempo: boolean): string | null {
  if (conPin) return '¿Hay un error? Entra con tu contraseña para deshacer el check-in.';
  return aTiempo ? null : '¿Hay un error? El administrador o el dueño pueden deshacer el check-in.';
}

const ComoVa = ({
  reserva: { cierre, salida },
  hoy,
}: {
  readonly reserva: Reserva;
  readonly hoy: Fecha;
}) =>
  cierre ? (
    <InsigniaEstado tono="neutro" icono="check">
      Ya salió
    </InsigniaEstado>
  ) : salida < hoy ? (
    <InsigniaEstado tono="neutro">Sin check-out</InsigniaEstado>
  ) : (
    <InsigniaEstado tono="exito" icono="cama">
      Alojado
    </InsigniaEstado>
  );

const Donde = ({
  numero,
  enlaceCuenta,
  enlaceHabitacion,
  impide,
  reserva,
  hoy,
  deshacer,
}: {
  readonly numero: string;
  readonly enlaceCuenta: ReactNode;
  readonly enlaceHabitacion: ReactNode;
  /** Por qué no lo puede deshacer; null: puede. */
  readonly impide: string | null;
  readonly reserva: Reserva;
  readonly hoy: Fecha;
  /** null: ya nadie puede. */
  readonly deshacer: ReactNode;
}) => (
  <Tarjeta className="space-y-4">
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <strong className="font-titulo text-titulo font-semibold tabular-nums">{numero}</strong>
      <ComoVa {...{ reserva, hoy }} />
    </p>
    <div className="flex flex-wrap gap-3 empty:hidden">
      {enlaceCuenta}
      {enlaceHabitacion}
      {impide === null ? deshacer : null}
    </div>
    {impide === null ? null : <p className="text-detalle text-texto-suave">{impide}</p>}
  </Tarjeta>
);

/** El botón y su pregunta. */
function Deshacer({ checkIn, ...cual }: Omit<Parameters<typeof DialogoDeshacer>[0], 'alCerrar'>) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton
        variante="fantasma"
        className="h-auto max-w-full whitespace-normal"
        onClick={() => {
          checkIn.olvidar();
          setAbierto(true);
        }}
      >
        Deshacer check-in
      </Boton>
      {abierto ? (
        <DialogoDeshacer
          {...{ checkIn, ...cual }}
          alCerrar={() => {
            setAbierto(false);
          }}
        />
      ) : null}
    </>
  );
}
