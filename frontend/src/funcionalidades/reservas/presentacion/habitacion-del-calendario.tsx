import { Boton } from '@/compartido/ui/boton';
import { Icono } from '@/compartido/ui/iconos';

import type { HabitacionElegida } from '../dominio/borrador';

/** Cuál se va a reservar, si se eligió en el calendario (#85). Sin elegir, el sistema asigna una libre. */
export function HabitacionDelCalendario({
  habitacion,
  alSoltar,
}: {
  readonly habitacion: HabitacionElegida | null;
  readonly alSoltar: () => void;
}) {
  if (!habitacion) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-superficie-alterna px-4 py-2">
      <Icono nombre="cama" className="text-primario" />
      <p className="flex-1">
        Será la <strong className="font-semibold">{habitacion.numero}</strong>, la que elegiste en
        el calendario.
      </p>
      <Boton variante="fantasma" onClick={alSoltar}>
        Asignar cualquiera
      </Boton>
    </div>
  );
}
