import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorSedes } from '../dominio/sede';
import { mensajeErrorSedes } from './textos-sedes';

export function AvisoErrorSedes({
  error,
  reintentar,
}: {
  readonly error: ErrorSedes;
  readonly reintentar?: () => void;
}) {
  const { titulo, detalle } = mensajeErrorSedes(error);
  const reintentable = error.tipo === 'sin-conexion' || error.tipo === 'inesperado';
  return (
    <Aviso tono={error.tipo === 'sin-permiso' ? 'info' : 'peligro'} titulo={titulo}>
      <p>{detalle}</p>
      {reintentar && reintentable ? (
        <Boton variante="secundario" className="mt-3" onClick={reintentar}>
          Reintentar
        </Boton>
      ) : null}
    </Aviso>
  );
}
