import { Link } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';

/** «← Habitaciones», arriba del título: la salida sin guardar nada. */
export function EnlaceHabitaciones() {
  return (
    <Link to="/habitaciones" className={`${clasesEnlaceTexto} gap-2`}>
      <Icono nombre="flecha" className="rotate-180" />
      Habitaciones
    </Link>
  );
}
