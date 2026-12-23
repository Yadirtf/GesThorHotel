import { type ReactNode, useCallback, useId } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ErrorCampo } from '@/compartido/ui/partes-campo';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { ElegirHuesped, type PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';
import { FrasesDeLaSede } from '@/funcionalidades/politicas';

import { ofrecibles, porQueNoHay } from '../dominio/cotizacion';
import { leerEstadia } from '../dominio/estadia';
import { AvisoCambioPrecio } from './aviso-cambio-precio';
import { AvisoRetomar } from './aviso-retomar';
import { SeccionFechas } from './seccion-fechas';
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
  const { refPantalla, borrador, errores, hoy, elegido, cambiar } = reserva;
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
          <Tarjeta aria-label="Fechas y habitación" className="space-y-8">
            <SeccionFechas
              {...{ borrador, errores, hoy }}
              alCambiar={cambiar}
              alSalir={reserva.revisarFechas}
            />
            <SeccionTipo
              {...{ borrador, elegido }}
              cotizacion={reserva.cotizacion}
              conFechas={leerEstadia(borrador, hoy) !== null}
              error={errores.tipo}
              enlaceHabitaciones={enlaces.enlaceHabitaciones}
              enlaceTarifas={enlaces.enlaceTarifas}
              alCambiar={cambiar}
            />
          </Tarjeta>
          <div className="space-y-6">
            <SeccionHuesped {...enlaces} reserva={reserva} />
            <FrasesDeLaSede sedeId={sede.sedeId} />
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

/** Por qué todavía no hay un total. */
function sinPrecio(respuesta: Reserva['cotizacion']['respuesta']): string {
  if (!respuesta) return 'Elige las fechas';
  if (!respuesta.ok) return 'No pudimos consultar el precio';
  if (ofrecibles(respuesta.valor).length > 0) return 'Elige una habitación';
  const { estanciaMinima } = respuesta.valor;
  return porQueNoHay(respuesta.valor) === 'estancia-minima' && estanciaMinima !== null
    ? `Faltan noches: mínimo ${estanciaMinima}`
    : 'No hay qué ofrecer en esas fechas';
}

/** El total que se le dice, siempre a la vista junto al botón. */
function BarraCrear({
  reserva: { borrador, hoy, elegido, cotizacion, cambioPrecio, registrando, crear },
}: {
  readonly reserva: Reserva;
}) {
  const calculando = leerEstadia(borrador, hoy) !== null && !cotizacion.respuesta;
  return (
    <BarraAcciones
      fija
      // Va suelta en la página, no dentro de una tarjeta: no debe salirse de sus márgenes.
      className="mx-0 px-4"
      estado={
        <p aria-live="polite">
          {elegido ? (
            <>
              <span className="block text-subtitulo font-semibold text-texto tabular-nums">
                {textoDinero(elegido.total)}
              </span>
              {cambioPrecio
                ? `Cambió: antes ${textoDinero(cambioPrecio.antes)}`
                : 'Total por habitación, con impuestos incluidos.'}
            </>
          ) : calculando ? (
            'Calculando el precio…'
          ) : (
            sinPrecio(cotizacion.respuesta)
          )}
        </p>
      }
    >
      <Boton
        className="flex-1 sm:flex-none"
        // Mientras se registra al huésped, lo que sigue es guardarlo.
        variante={registrando ? 'secundario' : 'primario'}
        aria-disabled={calculando || undefined}
        onClick={crear}
      >
        Crear reserva
      </Boton>
    </BarraAcciones>
  );
}
