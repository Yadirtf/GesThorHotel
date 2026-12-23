import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { EstadoLimpieza } from '../dominio/estado-limpieza';
import { ASPECTO } from './textos-limpieza';

/** El filtro no deja nada a la vista: «No hay habitaciones sucias». */
export function SinCoincidencias({
  estado,
  piso,
  alVerTodas,
}: {
  readonly estado: EstadoLimpieza;
  /** El nombre del piso elegido, si hay uno. */
  readonly piso: string | undefined;
  readonly alVerTodas: () => void;
}) {
  const { icono, varias } = ASPECTO[estado];
  return (
    <EstadoVacio
      icono={icono}
      titulo={`No hay habitaciones ${varias.toLowerCase()}`}
      descripcion={piso ? `En ${piso}, por ahora.` : 'Por ahora.'}
      accion={
        <Boton variante="secundario" onClick={alVerTodas}>
          {piso ? `Ver todo ${piso}` : 'Ver todas'}
        </Boton>
      }
    />
  );
}
