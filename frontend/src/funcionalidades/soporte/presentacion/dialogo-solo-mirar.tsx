import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';

import { useSoporte } from './contexto-soporte';

/** Uno solo para toda la app: los botones del hotel siguen a la vista, y así se sabe por qué no hacen nada. */
export function DialogoSoloMirar() {
  const { rechazado, alEntendido } = useSoporte();
  return (
    <Dialogo
      abierto={rechazado}
      alCerrar={alEntendido}
      titulo="Aquí solo puedes mirar"
      descripcion="No se guardó nada. Pídele al hotel que lo haga desde su cuenta."
      acciones={<Boton onClick={alEntendido}>Entendido</Boton>}
    />
  );
}
