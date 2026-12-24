import type { ReactNode } from 'react';

import { Contador } from '@/compartido/ui/contador';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';
import type { PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';
import { FrasesDeLaSede } from '@/funcionalidades/politicas';

import { leerEstadia, MAXIMO_PERSONAS } from '../dominio/estadia';
import { AvisoCambioPrecio } from './aviso-cambio-precio';
import { AvisoRetomar } from './aviso-retomar';
import { BarraCrear } from './barra-crear';
import { useLlevarFechasAGrupo } from './grupos/use-borrador-grupo';
import { SeccionFechas } from './seccion-fechas';
import { SeccionHuesped } from './seccion-huesped';
import { SeccionPlan } from './seccion-plan';
import { SeccionTipo } from './seccion-tipo';
import { noReembolsable } from './textos-precio';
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
  /** Para quien pide varias habitaciones; null con PIN. */
  readonly enlaceGrupo: ((alIr: () => void) => ReactNode) | null;
  readonly alCrear: () => void;
}

/** Reservar mientras se habla por teléfono: cuándo, qué habitación y a nombre de quién. */
export function PaginaNuevaReserva({
  sede,
  enlaceVolver,
  enlaceGrupo,
  alCrear,
  ...enlaces
}: PropiedadesPaginaNuevaReserva) {
  const reserva = useNuevaReserva(sede.sedeId, alCrear);
  const { refPantalla, borrador, errores, elegido } = reserva;
  const llevarFechas = useLlevarFechasAGrupo(sede.sedeId);
  const mensajes = Object.values(errores);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Nueva reserva"
        descripcion={enlaceGrupo?.(() => {
          llevarFechas(borrador);
        })}
      />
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
            <SeccionHuesped
              {...enlaces}
              titulo="¿A nombre de quién?"
              elegido={borrador}
              error={errores.huesped}
              alElegir={reserva.cambiar}
              alRegistrar={reserva.setRegistrando}
            />
            <FrasesDeLaSede
              sedeId={sede.sedeId}
              noReembolsable={noReembolsable(borrador, reserva)}
            />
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
        titulo="¿Cuándo y cuántos?"
        escritas={borrador}
        {...{ errores, hoy }}
        alCambiar={cambiar}
        alSalir={reserva.revisarFechas}
      >
        <Contador
          etiqueta="Personas"
          cantidad={borrador.personas}
          minimo={1}
          maximo={MAXIMO_PERSONAS}
          alCambiar={(personas) => {
            cambiar({ personas });
          }}
        />
      </SeccionFechas>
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
