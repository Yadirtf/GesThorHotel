import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorClientes } from '../dominio/cliente';
import { mensajeDe } from './textos-clientes';

/** Por qué no se pudo, enfocado. `clave` cambia en cada intento. */
export function AvisoError({
  error,
  clave,
}: {
  readonly error: ErrorClientes;
  readonly clave: number;
}) {
  const { titulo, detalle } = mensajeDe(error);
  return (
    <ZonaEnfocada key={clave}>
      <Aviso tono="peligro" titulo={titulo}>
        {detalle}
      </Aviso>
    </ZonaEnfocada>
  );
}
