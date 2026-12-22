import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorHuespedes } from '../dominio/huespedes';
import { mensajeErrorHuespedes } from './textos-huespedes';

/** Lo que se ve si una pantalla no pudo cargar. */
export function CargaFallida({
  error,
  cargando,
  alReintentar,
}: {
  readonly error: ErrorHuespedes;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  const { titulo, detalle } = mensajeErrorHuespedes(error);
  return (
    <Aviso tono="peligro" titulo={titulo}>
      <p>{detalle}</p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
