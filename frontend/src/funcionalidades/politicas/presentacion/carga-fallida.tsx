import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorPoliticas } from '../dominio/politicas';

/** Lo que se ve si no se pudieron cargar. */
export function CargaFallida({
  error,
  cargando,
  alReintentar,
}: {
  readonly error: ErrorPoliticas;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar las políticas">
      <p>
        {error.tipo === 'sin-conexion'
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
