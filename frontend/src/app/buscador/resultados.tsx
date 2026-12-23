import { Link, type LinkProps } from '@tanstack/react-router';

import type { FilaBusqueda } from '@/compartido/dominio/grupo-busqueda';
import type { NombreIcono } from '@/compartido/ui/iconos';
import { clasesResultado, ContenidoResultado } from '@/compartido/ui/resultado-busqueda';

import { GrupoResultados } from './grupo-resultados';
import type { SedeBuscada, useBusquedaGlobal } from './use-busqueda-global';

const irAReserva =
  (sedeId: string) =>
  (id: string): LinkProps => ({
    to: '/reservas',
    state: { buscada: { que: 'reserva', id, sedeId } },
  });
const irAHabitacion =
  (sedeId: string) =>
  (id: string): LinkProps => ({
    // Sin filtros: con uno puesto, la habitación podría no verse.
    to: '/limpieza',
    search: {},
    state: { buscada: { que: 'habitacion', id, sedeId } },
    // La pantalla baja sola hasta la habitación.
    resetScroll: false,
  });
const irAHuesped = (huespedId: string): LinkProps => ({
  to: '/huespedes/$huespedId',
  params: { huespedId },
});

/** Lo encontrado, en el orden en que se pregunta en recepción. */
export function Resultados({
  busqueda: { reserva, habitaciones, personas },
  sede,
  pideContrasena,
  alElegir,
}: {
  readonly busqueda: Pick<
    ReturnType<typeof useBusquedaGlobal>,
    'reserva' | 'habitaciones' | 'personas'
  >;
  readonly sede: SedeBuscada;
  /** Entró con PIN: la ficha del huésped le pedirá la contraseña. */
  readonly pideContrasena: boolean;
  readonly alElegir: () => void;
}) {
  const enlace =
    (icono: NombreIcono, destino: (id: string) => LinkProps, candado = false) =>
    (fila: FilaBusqueda) => (
      <Link
        {...destino(fila.id)}
        data-resultado
        className={clasesResultado}
        onClick={(evento) => {
          // En otra pestaña, aquí se sigue buscando.
          if (!evento.ctrlKey && !evento.metaKey && !evento.shiftKey) alElegir();
        }}
      >
        <ContenidoResultado fila={fila} icono={icono} pideContrasena={candado} />
      </Link>
    );
  const enSede = sede.nombre ? ` en ${sede.nombre}` : '';
  return (
    <>
      <GrupoResultados
        titulo={`Reservas${enSede}`}
        grupo={reserva}
        enlace={enlace('calendario', irAReserva(sede.sedeId))}
      />
      <GrupoResultados
        titulo={`Habitaciones${enSede}`}
        grupo={habitaciones}
        enlace={enlace('cama', irAHabitacion(sede.sedeId))}
      />
      <GrupoResultados
        titulo="Huéspedes"
        grupo={personas}
        enlace={enlace('usuario', irAHuesped, pideContrasena)}
      />
    </>
  );
}
