import type { Resultado } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorInventario } from '../dominio/inventario';
import { mensajeErrorInventario } from './textos-inventario';

/** El campo con error, si lo hay. */
export const errorDe = (
  resultado: Resultado<unknown, ErrorInventario> | undefined,
  campo: string,
): string | undefined =>
  resultado && !resultado.ok && resultado.error.tipo === 'datos'
    ? resultado.error.campos[campo]
    : undefined;

/**
 * Por qué no se pudo, enfocado y a la vista. `clave` cambia en cada envío para que tome el foco otra vez. Los
 * errores de un campo no van aquí: se marcan en el campo.
 */
export function AvisoDeFallo({
  resultado,
  clave,
  conFormulario = false,
}: {
  readonly resultado: Resultado<unknown, ErrorInventario> | undefined;
  readonly clave: number;
  readonly conFormulario?: boolean;
}) {
  if (!resultado || resultado.ok || resultado.error.tipo === 'datos') return null;
  const { titulo, detalle } = mensajeErrorInventario(resultado.error);
  const reintentable = ['sin-conexion', 'inesperado'].includes(resultado.error.tipo);
  return (
    <ZonaEnfocada key={clave}>
      <Aviso tono={resultado.error.tipo === 'sin-permiso' ? 'info' : 'peligro'} titulo={titulo}>
        <p>{detalle}</p>
        {conFormulario && reintentable ? <p>Lo que escribiste sigue aquí.</p> : null}
      </Aviso>
    </ZonaEnfocada>
  );
}
