import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { Contador } from '@/compartido/ui/contador';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { conEmpresa } from '../dominio/borrador';
import { leerEstadia, MAXIMO_PERSONAS } from '../dominio/estadia';
import type { PropiedadesPaginaNuevaReserva } from './pagina-nueva-reserva';
import { SeccionEmpresa } from './seccion-empresa';
import { SeccionFechas } from './seccion-fechas';
import { SeccionPlan } from './seccion-plan';
import { SeccionTipo } from './seccion-tipo';
import type { useNuevaReserva } from './use-nueva-reserva';

type Reserva = ReturnType<typeof useNuevaReserva>;

/** Cuándo, qué habitación y con qué plan. */
export function QueSeReserva({
  reserva,
  ...enlaces
}: Pick<PropiedadesPaginaNuevaReserva, 'enlaceHabitaciones' | 'enlaceTarifas' | 'empresa'> & {
  readonly reserva: Reserva;
}) {
  const { borrador, errores, hoy, habitacion, cotizacion, cambiar } = reserva;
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
      <EmpresaYPlan reserva={reserva} empresa={enlaces.empresa} />
    </Tarjeta>
  );
}

/** Por cuál empresa viene y con qué plan: la empresa puede tener una tarifa de convenio. */
function EmpresaYPlan({
  reserva,
  empresa,
}: Pick<PropiedadesPaginaNuevaReserva, 'empresa'> & { readonly reserva: Reserva }) {
  const { borrador, errores, habitacion, cotizacion, cambiar } = reserva;
  const { respuesta } = cotizacion;
  return (
    <>
      {empresa ? (
        <SeccionEmpresa
          compania={borrador.compania}
          eligiendo={reserva.eligiendoEmpresa}
          error={errores.compania}
          enlaceNueva={empresa.enlaceNueva}
          alEligiendo={reserva.setEligiendoEmpresa}
          alElegir={(compania) => {
            cambiar(conEmpresa(borrador, compania));
          }}
        />
      ) : null}
      {borrador.compania && !respuesta && cotizacion.cargando ? (
        <CargandoFichas etiqueta="Buscando su tarifa de convenio" />
      ) : null}
      <SeccionPlan
        cotizacion={respuesta?.ok ? respuesta.valor : null}
        habitacion={habitacion}
        plan={borrador.plan}
        error={errores.plan}
        alCambiar={({ plan }) => {
          cambiar({ plan, planElegido: true });
        }}
      />
    </>
  );
}
