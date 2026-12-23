import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import { textoFechas } from '@/funcionalidades/reservas';

import type {
  EstadiaCalendario,
  HabitacionCalendario,
  TipoCalendario,
} from '../dominio/calendario';
import { situacionDe } from '../dominio/situacion';
import { MarcaSituacion } from './leyenda';
import { quienEs } from './textos-calendario';

export interface EstadiaAbierta {
  readonly estadia: EstadiaCalendario;
  readonly habitacion: HabitacionCalendario;
}

/** La reserva que se tocó, sin salir del calendario. */
export function HojaEstadia({
  abierta,
  tipos,
  hoy,
  enlaceReserva,
  alCerrar,
}: {
  readonly abierta: EstadiaAbierta | null;
  readonly tipos: readonly TipoCalendario[];
  readonly hoy: Fecha;
  readonly enlaceReserva: (numero: number) => ReactNode;
  readonly alCerrar: () => void;
}) {
  return (
    <HojaInferior
      abierto={abierta !== null}
      alCerrar={alCerrar}
      titulo={abierta ? quienEs(abierta.estadia) : ''}
      centradaEnEscritorio
    >
      {abierta ? (
        <Detalle {...abierta} tipos={tipos} hoy={hoy}>
          {enlaceReserva(abierta.estadia.numero)}
        </Detalle>
      ) : null}
    </HojaInferior>
  );
}

function Detalle({
  estadia,
  habitacion,
  tipos,
  hoy,
  children,
}: EstadiaAbierta & {
  readonly tipos: readonly TipoCalendario[];
  readonly hoy: Fecha;
  readonly children: ReactNode;
}) {
  const nombre = (id: string) => tipos.find((t) => t.tipoId === id)?.nombre ?? 'Otro tipo';
  const datos = [
    ['Reserva', String(estadia.numero)],
    ['Habitación', `${habitacion.numero}, ${nombre(habitacion.tipoId)}`],
    ['Fechas', textoFechas(estadia, hoy)],
    ['Quiénes', textoPersonas(estadia.personas)],
  ] as const;
  return (
    <>
      <MarcaSituacion situacion={situacionDe(estadia, hoy)} />
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
        {datos.map(([que, dato]) => (
          <div key={que} className="contents">
            <dt className="text-texto-suave">{que}</dt>
            <dd className="font-medium">{dato}</dd>
          </div>
        ))}
      </dl>
      {estadia.tipoVendidoId ? (
        <p className="text-detalle text-texto-suave">
          Se le vendió {nombre(estadia.tipoVendidoId)}.
        </p>
      ) : null}
      <div className="flex flex-col">{children}</div>
    </>
  );
}
