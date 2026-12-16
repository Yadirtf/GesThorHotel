import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { Resultado } from '@gesthor/dominio';

import type { ErrorSedes } from '../dominio/sede';
import { mensajeErrorSedes } from './textos-sedes';

export function AvisoErrorSedes({
  error,
  reintentar,
  conFormulario = false,
}: {
  readonly error: ErrorSedes;
  readonly reintentar?: () => void;
  /** En un formulario: se dice que lo escrito sigue ahí. */
  readonly conFormulario?: boolean;
}) {
  const { titulo, detalle } = mensajeErrorSedes(error);
  const reintentable = error.tipo === 'sin-conexion' || error.tipo === 'inesperado';
  return (
    <Aviso tono={error.tipo === 'sin-permiso' ? 'info' : 'peligro'} titulo={titulo}>
      <p>{detalle}</p>
      {conFormulario && reintentable ? <p>Lo que escribiste sigue aquí.</p> : null}
      {reintentar && reintentable ? (
        <Boton variante="secundario" className="mt-3" onClick={reintentar}>
          Reintentar
        </Boton>
      ) : null}
    </Aviso>
  );
}

/**
 * El resultado de una acción, enfocado y a la vista (ver ZonaEnfocada). `clave` cambia en cada envío para que
 * el aviso tome el foco otra vez. Los errores de un campo no van aquí: se marcan en el campo.
 */
export function AvisoDeResultado({
  resultado,
  clave,
  exito,
  conFormulario = false,
}: {
  readonly resultado: Resultado<unknown, ErrorSedes> | undefined;
  readonly clave: number;
  readonly exito?: string;
  readonly conFormulario?: boolean;
}) {
  if (!resultado || (resultado.ok && !exito)) return null;
  if (!resultado.ok && resultado.error.tipo === 'datos') return null;
  return (
    <ZonaEnfocada key={clave}>
      {resultado.ok ? (
        <Aviso tono="exito" titulo={exito ?? ''} />
      ) : (
        <AvisoErrorSedes error={resultado.error} conFormulario={conFormulario} />
      )}
    </ZonaEnfocada>
  );
}
