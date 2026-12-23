import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

/** No se pudo leer: por qué, y el botón para volver a intentarlo. */
export function FalloAlCargar({
  que,
  sinConexion,
  cargando,
  alReintentar,
}: {
  readonly que: string;
  readonly sinConexion: boolean;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  return (
    <Aviso tono="peligro" titulo={`No pudimos cargar ${que}`}>
      <p>
        {sinConexion
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
