import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import {
  puedeCambiarDeHabitacion,
  quienEs,
  seCambia,
  textoFechas,
  yaEmpezo,
} from '@/funcionalidades/reservas';

import type { Calendario, EstadiaCalendario, HabitacionCalendario } from '../dominio/calendario';
import { dondeEstuvo } from '../dominio/dejadas';
import { situacionDe } from '../dominio/situacion';
import { MarcaSituacion } from './leyenda';

export interface EstadiaAbierta {
  readonly estadia: EstadiaCalendario;
  readonly habitacion: HabitacionCalendario;
}

/** La reserva que se tocó, sin salir del calendario. */
export function HojaEstadia({
  abierta,
  calendario,
  enlaceReserva,
  enlaceCuenta,
  enlaceCheckIn,
  enlaceHabitacion,
  alMover,
  alCerrar,
}: {
  readonly abierta: EstadiaAbierta | null;
  readonly calendario: Calendario;
  readonly enlaceReserva: (numero: number, principal: boolean) => ReactNode;
  readonly enlaceCuenta: ((estadia: EstadiaCalendario, principal: boolean) => ReactNode) | null;
  /** Hacer su check-in, o ver el que ya tiene. */
  readonly enlaceCheckIn: (estadia: EstadiaCalendario, principal: boolean) => ReactNode;
  /** Pasar a otra a quien ya está adentro (#103). */
  readonly enlaceHabitacion: (estadia: EstadiaCalendario) => ReactNode;
  /** Pasarla a otra habitación o a otras fechas. */
  readonly alMover: (abierta: EstadiaAbierta) => void;
  readonly alCerrar: () => void;
}) {
  const { hoy } = calendario;
  const cambia = abierta !== null && seCambia(abierta.estadia, hoy);
  const enSusDias = cambia && abierta.estadia.entrada <= hoy;
  const pasa = abierta !== null && puedeCambiarDeHabitacion(abierta.estadia, hoy);
  // El día en que entra se viene a recibirlo; desde ahí, a cobrar.
  const falta = enSusDias && !abierta.estadia.alojado;
  const recibe = falta && abierta.estadia.entrada === hoy;
  const cobra =
    abierta !== null && enlaceCuenta !== null && abierta.estadia.entrada <= hoy && !recibe;
  return (
    <HojaInferior
      abierto={abierta !== null}
      alCerrar={alCerrar}
      titulo={abierta ? quienEs(abierta.estadia) : ''}
      centradaEnEscritorio
    >
      {abierta ? (
        <Detalle {...abierta} calendario={calendario}>
          {recibe ? enlaceCheckIn(abierta.estadia, true) : null}
          {cobra ? enlaceCuenta(abierta.estadia, true) : null}
          {falta && !recibe ? enlaceCheckIn(abierta.estadia, false) : null}
          {cambia ? (
            <Boton
              variante={cobra || recibe ? 'secundario' : 'primario'}
              onClick={() => {
                alMover(abierta);
              }}
            >
              {yaEmpezo(abierta.estadia, hoy)
                ? 'Alargar la estadía'
                : 'Cambiar habitación o fechas'}
            </Boton>
          ) : null}
          {pasa ? enlaceHabitacion(abierta.estadia) : null}
          {enSusDias && !falta ? enlaceCheckIn(abierta.estadia, false) : null}
          {enlaceReserva(abierta.estadia.numero, !cambia && !cobra)}
          {cobra ? null : enlaceCuenta?.(abierta.estadia, false)}
        </Detalle>
      ) : null}
    </HojaInferior>
  );
}

export const Datos = ({
  datos,
}: {
  readonly datos: readonly (readonly [que: string, dato: string])[];
}) => (
  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
    {datos.map(([que, dato]) => (
      <div key={`${que}${dato}`} className="contents">
        <dt className="text-texto-suave">{que}</dt>
        <dd className="font-medium">{dato}</dd>
      </div>
    ))}
  </dl>
);

function Detalle({
  estadia,
  habitacion,
  calendario,
  children,
}: EstadiaAbierta & {
  readonly calendario: Calendario;
  readonly children: ReactNode;
}) {
  const { tipos, hoy } = calendario;
  const nombre = (id: string) => tipos.find((t) => t.tipoId === id)?.nombre ?? 'Otro tipo';
  const datos = [
    ['Reserva', String(estadia.numero)],
    ['Habitación', `${habitacion.numero}, ${nombre(habitacion.tipoId)}`],
    ...dondeEstuvo(calendario, estadia.reservaId).map(
      ({ numero, hasta }) =>
        ['Antes', `${numero}, hasta el ${textoDiaSemana(hasta, hoy)}`] as const,
    ),
    ['Fechas', textoFechas(estadia, hoy)],
    ['Quiénes', textoPersonas(estadia.personas)],
  ] as const;
  return (
    <>
      <MarcaSituacion situacion={situacionDe(estadia, hoy)} />
      <Datos datos={datos} />
      {estadia.tipoVendidoId ? (
        <p className="text-detalle text-texto-suave">
          Se le vendió {nombre(estadia.tipoVendidoId)}.
        </p>
      ) : null}
      <div className="flex flex-col gap-2">{children}</div>
    </>
  );
}
