import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorEquipo } from '../dominio/equipo';
import { mensajeErrorEquipo } from './textos-equipo';

export function AvisoErrorEquipo({
  error,
  reintentar,
  sobre = 'persona',
}: {
  readonly error: ErrorEquipo;
  readonly reintentar?: () => void;
  /** De qué habla el error cuando algo ya no existe. */
  readonly sobre?: 'persona' | 'invitacion';
}) {
  const { titulo, detalle } = mensajeErrorEquipo(error, sobre);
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
