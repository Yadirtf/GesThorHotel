import { Link } from '@tanstack/react-router';

import { clasesEnlaceTexto } from './enlace-boton';

export function VolverAInicio() {
  return (
    <Link to="/" className={clasesEnlaceTexto}>
      Volver a Inicio
    </Link>
  );
}
