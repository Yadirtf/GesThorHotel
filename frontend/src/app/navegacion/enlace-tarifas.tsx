import { Link } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';

/** «← Tarifas», arriba del título: la salida sin guardar nada. */
export function EnlaceTarifas() {
  return (
    <Link to="/tarifas" className={`${clasesEnlaceTexto} gap-2`}>
      <Icono nombre="flecha" className="rotate-180" />
      Tarifas
    </Link>
  );
}
