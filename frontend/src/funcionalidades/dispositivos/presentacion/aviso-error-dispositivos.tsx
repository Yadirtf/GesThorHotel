import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';

import type { ErrorDispositivos } from '../dominio/dispositivo';

function textos(
  error: ErrorDispositivos,
  alCargar: boolean,
): { readonly titulo: string; readonly detalle: string } {
  switch (error.tipo) {
    case 'nombre':
    case 'rechazado':
      return { titulo: 'No se pudo marcar', detalle: error.mensaje };
    case 'sin-permiso':
      return {
        titulo: 'No puedes gestionar los dispositivos de esta sede',
        detalle: 'Lo hace un dueño o quien la administra.',
      };
    case 'no-encontrado':
      return {
        titulo: 'Ese dispositivo ya no estaba marcado',
        detalle: 'Actualizamos la lista.',
      };
    default:
      return {
        titulo: alCargar ? 'No pudimos cargar los dispositivos' : 'No pudimos guardar el cambio',
        detalle:
          error.tipo === 'sin-conexion'
            ? 'Revisa tu internet y vuelve a intentarlo.'
            : 'Vuelve a intentarlo en un momento.',
      };
  }
}

/** Con `reintentar`, es la lista la que no cargó; sin él, falló una acción y su botón sigue a mano. */
export function AvisoErrorDispositivos({
  error,
  reintentar,
}: {
  readonly error: ErrorDispositivos;
  readonly reintentar?: () => void;
}) {
  const { titulo, detalle } = textos(error, reintentar !== undefined);
  const reintentable = error.tipo === 'sin-conexion' || error.tipo === 'inesperado';
  return (
    <Aviso
      tono={reintentable ? 'peligro' : error.tipo === 'rechazado' ? 'advertencia' : 'info'}
      titulo={titulo}
    >
      <p>{detalle}</p>
      {reintentar && reintentable ? (
        <Boton variante="secundario" className="mt-3" onClick={reintentar}>
          Reintentar
        </Boton>
      ) : null}
    </Aviso>
  );
}
