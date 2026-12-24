import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { ErrorBuscar } from '../../dominio/reserva';

export function GrupoSinCargar({
  error,
  conPin,
  cargando,
  alReintentar,
}: {
  readonly error: ErrorBuscar;
  readonly conPin: boolean;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  if (error === 'no-encontrada') {
    return (
      <EstadoVacio
        nivel={1}
        icono="equipo"
        titulo="No encontramos ese grupo"
        descripcion={
          conPin
            ? 'Si ya terminó, entra con tu contraseña para verlo.'
            : 'Puede ser de otra sede. Míralo en la lista de grupos.'
        }
      />
    );
  }
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar el grupo">
      <p>
        {error === 'sin-conexion'
          ? 'Revisa tu internet.'
          : error === 'muy-seguido'
            ? 'Espera un minuto y vuelve a intentarlo.'
            : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
