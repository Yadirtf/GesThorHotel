import { Link } from '@tanstack/react-router';

import { clasesEnlaceBoton } from '../componentes/enlace-boton';

/** Lo que falta para poder poner precios. */
export const EnlaceCrearHabitaciones = () => (
  <Link to="/habitaciones/agregar" className={clasesEnlaceBoton}>
    Crear mis habitaciones
  </Link>
);
