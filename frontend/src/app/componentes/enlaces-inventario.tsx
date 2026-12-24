import { Link } from '@tanstack/react-router';

import { clasesEnlaceBoton } from './enlace-boton';

/** Lo que falta para poder vender, solo a quien le corresponde; a los demás se les dice a quién pedirlo. */
export const enlaceInventario = (permisos: readonly string[]) =>
  permisos.includes('habitaciones.gestionar') ? (
    <Link to="/habitaciones" className={clasesEnlaceBoton}>
      Crear habitaciones
    </Link>
  ) : null;

export const enlacePrecios = (permisos: readonly string[]) =>
  permisos.includes('tarifas.gestionar') ? (
    <Link to="/tarifas" className={clasesEnlaceBoton}>
      Poner los precios
    </Link>
  ) : null;
