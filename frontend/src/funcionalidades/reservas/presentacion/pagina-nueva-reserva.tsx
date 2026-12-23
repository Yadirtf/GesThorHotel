import { type Fecha, finDeRetracto } from '@gesthor/dominio';
import { type ReactNode, useCallback, useId } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ErrorCampo } from '@/compartido/ui/partes-campo';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { ElegirHuesped, type PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';
import { FrasesDeLaSede } from '@/funcionalidades/politicas';

import type { Borrador } from '../dominio/borrador';
import { leerEstadia } from '../dominio/estadia';
import { AvisoCambioPrecio } from './aviso-cambio-precio';
import { AvisoRetomar } from './aviso-retomar';
import { BarraCrear } from './barra-crear';
import { SeccionFechas } from './seccion-fechas';
import { SeccionPlan } from './seccion-plan';
import { SeccionTipo } from './seccion-tipo';
import { useNuevaReserva } from './use-nueva-reserva';

export interface PropiedadesPaginaNuevaReserva extends Pick<
  PropiedadesElegirHuesped,
  'enlaceContacto' | 'claseEnlace' | 'alPendiente'
> {
  readonly sede: AccesoListo['sede'];
  readonly enlaceVolver: ReactNode;
  /** null si no le corresponde: se le dice a quién pedirlo. */
  readonly enlaceHabitaciones: ReactNode;
  readonly enlaceTarifas: ReactNode;
  readonly alCrear: () => void;
}

/** Reservar mientras se habla por teléfono: cuándo, qué habitación y a nombre de quién. */
export function PaginaNuevaReserva({
  sede,
  enlaceVolver,
  alCrear,
  ...enlaces
}: PropiedadesPaginaNuevaReserva) {
  const reserva = useNuevaReserva(sede.sedeId, alCrear);
  const { refPantalla, borrador, errores, hoy, elegido } = reserva;
  const mensajes = Object.values(errores);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina antetitulo={sede.nombre} titulo="Nueva reserva" />
      <div ref={refPantalla} className="@container space-y-6">
        <AvisoRetomar
          rechazo={borrador.rechazo}
          retomado={reserva.retomado}
          elegido={elegido}
          alEmpezarDeNuevo={reserva.vaciar}
        />
        {mensajes.length > 1 ? (
          <ResumenErrores mensajes={mensajes} formulario={refPantalla} />
        ) : null}
        {/* Al empezar de nuevo, el buscador también. */}
        <div
          key={borrador.reservaId}
          className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 @4xl:grid-cols-2"
        >
          <QueSeReserva {...enlaces} reserva={reserva} />
          <div className="space-y-6">
            <SeccionHuesped {...enlaces} reserva={reserva} />
            <FrasesDeLaSede sedeId={sede.sedeId} noReembolsable={noReembolsableDe(borrador, hoy)} />
          </div>
        </div>
        {reserva.cambioPrecio ? (
          <AvisoCambioPrecio cambio={reserva.cambioPrecio} alDecirlo={reserva.yaSeDijo} />
        ) : null}
        <BarraCrear reserva={reserva} />
      </div>
    </>
  );
}

/** Si el plan no es reembolsable, si aun así alcanza a arrepentirse sin costo. */
function noReembolsableDe(borrador: Borrador, hoy: Fecha) {
  if (!borrador.plan?.noReembolsable) return null;
  const estadia = leerEstadia(borrador, hoy);
  return { conRetracto: estadia !== null && finDeRetracto(hoy, estadia.entrada) !== null };
}

type Reserva = ReturnType<typeof useNuevaReserva>;

/** Cuándo, qué habitación y con qué plan. */
function QueSeReserva({
  reserva,
  ...enlaces
}: Pick<PropiedadesPaginaNuevaReserva, 'enlaceHabitaciones' | 'enlaceTarifas'> & {
  readonly reserva: Reserva;
}) {
  const { borrador, errores, hoy, habitacion, cotizacion, cambiar } = reserva;
  const { respuesta } = cotizacion;
  return (
    <Tarjeta aria-label="Fechas y habitación" className="space-y-8">
      <SeccionFechas
        {...{ borrador, errores, hoy }}
        alCambiar={cambiar}
        alSalir={reserva.revisarFechas}
      />
      <SeccionTipo
        borrador={borrador}
        elegido={habitacion}
        cotizacion={cotizacion}
        conFechas={leerEstadia(borrador, hoy) !== null}
        error={errores.tipo}
        enlaceHabitaciones={enlaces.enlaceHabitaciones}
        enlaceTarifas={enlaces.enlaceTarifas}
        alCambiar={cambiar}
      />
      <SeccionPlan
        cotizacion={respuesta?.ok ? respuesta.valor : null}
        habitacion={habitacion}
        plan={borrador.plan}
        error={errores.plan}
        alCambiar={cambiar}
      />
    </Tarjeta>
  );
}

function SeccionHuesped({
  reserva: { borrador, errores, cambiar, setRegistrando },
  enlaceContacto,
  claseEnlace,
  alPendiente,
}: Pick<PropiedadesPaginaNuevaReserva, 'enlaceContacto' | 'claseEnlace' | 'alPendiente'> & {
  readonly reserva: Reserva;
}) {
  const id = useId();
  const error = errores.huesped;
  const alLlenarFicha = useCallback(
    (pendiente: boolean) => {
      setRegistrando(pendiente);
      alPendiente(pendiente);
    },
    [setRegistrando, alPendiente],
  );
  return (
    <Tarjeta aria-labelledby={id}>
      <div
        role="group"
        aria-labelledby={id}
        aria-describedby={error ? `${id}-error` : undefined}
        {...(error ? { 'data-invalido': '', tabIndex: -1 } : {})}
        className="space-y-5 rounded-control"
      >
        <h2 id={id} className="font-titulo text-subtitulo font-semibold">
          ¿A nombre de quién?
        </h2>
        <ElegirHuesped
          elegido={borrador.huesped}
          sinDatos={borrador.sinDatos}
          enlaceContacto={enlaceContacto}
          claseEnlace={claseEnlace}
          alElegir={(huesped) => {
            cambiar({ huesped, sinDatos: false });
          }}
          alSeguirSinDatos={() => {
            cambiar({ huesped: null, sinDatos: true });
          }}
          alPendiente={alLlenarFicha}
        />
        {error ? <ErrorCampo id={`${id}-error`}>{error}</ErrorCampo> : null}
      </div>
    </Tarjeta>
  );
}
