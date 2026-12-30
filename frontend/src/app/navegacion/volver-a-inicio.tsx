import { Link } from '@tanstack/react-router';

import { useSoloSuLista } from './use-solo-su-lista';
import { clasesEnlaceTexto } from '../componentes/enlace-boton';

/** Quien solo ve su lista no tiene Inicio (#116): vuelve a ella. */
export function VolverAInicio() {
  const soloSuLista = useSoloSuLista();
  return (
    <Link to={soloSuLista ? '/limpieza' : '/'} className={clasesEnlaceTexto}>
      {soloSuLista ? 'Volver a tus habitaciones' : 'Volver a Inicio'}
    </Link>
  );
}
