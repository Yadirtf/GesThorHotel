import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorEquipo } from '../dominio/equipo';
import { mensajeErrorEquipo } from './textos-equipo';

export function AvisoErrorEquipo({
  error,
  reintentar,
}: {
  readonly error: ErrorEquipo;
  readonly reintentar?: () => void;
}) {
  const { titulo, detalle } = mensajeErrorEquipo(error);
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
