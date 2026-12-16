import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorVerificacion } from '../dominio/verificacion';
import { avisoVerificacion } from './textos-verificacion';

/** Error al cargar la verificación, con «Reintentar» cuando puede servir. */
export function AvisoErrorVerificacion({
  error,
  reintentar,
}: {
  readonly error: ErrorVerificacion;
  readonly reintentar: () => void;
}) {
  const { titulo, detalle } = avisoVerificacion(error);
  const puedeReintentar = error.tipo === 'sin-conexion' || error.tipo === 'inesperado';
  return (
    <Aviso tono={error.tipo === 'rechazado' ? 'info' : 'peligro'} titulo={titulo}>
      <p>{detalle}</p>
      {puedeReintentar ? (
        <Boton variante="secundario" className="mt-3" onClick={reintentar}>
          Reintentar
        </Boton>
      ) : null}
    </Aviso>
  );
}
