import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorClientes } from '../dominio/cliente';
import { mensajeDe } from './textos-clientes';
import { sinVuelta } from './use-clientes';

export function CargaFallida({
  error,
  cargando,
  conLoDeAntes = false,
  alReintentar,
}: {
  readonly error: ErrorClientes;
  /** Debajo sigue lo que se había traído. */
  readonly conLoDeAntes?: boolean;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  const { titulo, detalle } = mensajeDe(error);
  return (
    <Aviso tono="peligro" titulo={conLoDeAntes ? 'No pudimos actualizar esta página' : titulo}>
      <p>{conLoDeAntes ? `Lo que ves puede haber cambiado. ${detalle}` : detalle}</p>
      {sinVuelta(error) ? null : (
        <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
          Reintentar
        </Boton>
      )}
    </Aviso>
  );
}
