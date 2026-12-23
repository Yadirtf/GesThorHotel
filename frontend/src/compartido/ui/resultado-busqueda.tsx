import type { FilaBusqueda } from '../dominio/grupo-busqueda';
import { Icono, type NombreIcono } from './iconos';
import { InsigniaEstado } from './insignia-estado';

/** El enlace de un resultado ocupa toda la fila: se toca sin apuntar. */
export const clasesResultado =
  'flex min-h-(--altura-control) items-center gap-3 rounded-control px-3 py-2 text-texto transition-colors duration-150 hover:bg-superficie-alterna focus-visible:bg-superficie-alterna';

/** Lo que dice un resultado de búsqueda, dentro de su enlace. */
export function ContenidoResultado({
  fila: { titulo, detalles, insignia },
  icono,
  pideContrasena = false,
}: {
  readonly fila: FilaBusqueda;
  readonly icono: NombreIcono;
  readonly pideContrasena?: boolean;
}) {
  return (
    <>
      <Icono nombre={icono} className="text-texto-suave" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{titulo}</span>
        {detalles.map((detalle) => (
          <span key={detalle} className="block text-detalle break-words text-texto-suave">
            {detalle}
          </span>
        ))}
        {insignia ? (
          <span className="mt-1 block">
            <InsigniaEstado tono="neutro">{insignia}</InsigniaEstado>
          </span>
        ) : null}
        {pideContrasena ? (
          <span className="flex items-center gap-1.5 text-detalle text-texto-suave">
            <Icono nombre="candado" />
            Pide tu contraseña
          </span>
        ) : null}
      </span>
    </>
  );
}
