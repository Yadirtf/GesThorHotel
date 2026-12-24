import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorCaja } from '../dominio/caja';
import { AL_CARGAR } from './textos-errores-caja';

/** No se pudo leer: qué pasó y cómo seguir. */
export function AvisoCarga({
  causa,
  cargando,
  alReintentar,
}: {
  readonly causa: ErrorCaja;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  const { titulo, detalle } = AL_CARGAR[causa];
  return (
    <Aviso tono="advertencia" titulo={titulo}>
      <p>{detalle}</p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
