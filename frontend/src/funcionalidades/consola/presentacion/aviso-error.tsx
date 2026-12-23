import type { Resultado } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorConsola } from '../dominio/oferta-editable';

function mensajeDe(error: Exclude<ErrorConsola, { tipo: 'datos' }>) {
  switch (error.tipo) {
    case 'cambio':
      return {
        titulo: 'Los planes cambiaron en otra pestaña',
        detalle: 'Para no borrar esos cambios, lo tuyo todavía no quedó.',
      };
    case 'rechazada':
      return { titulo: 'Todavía no se puede', detalle: `${error.mensaje.replace(/\.$/, '')}.` };
    case 'sin-permiso':
      return {
        titulo: 'Esta cuenta ya no administra GesThorHotel',
        detalle: 'Sal y vuelve a entrar con tu contraseña y tu código.',
      };
    case 'sin-sesion':
      return { titulo: 'Tu sesión terminó', detalle: 'Vuelve a entrar para seguir.' };
    case 'sin-respuesta':
      return {
        titulo: 'La respuesta tardó demasiado',
        detalle: 'Puede que sí haya quedado. Mira la lista de planes antes de repetirlo.',
      };
    case 'sin-conexion':
      return { titulo: 'No hay conexión', detalle: 'Revisa tu internet y vuelve a intentarlo.' };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento.',
      };
  }
}

/** Por qué no se pudo, enfocado. Los errores de un campo se marcan en el campo. `clave` cambia en cada intento. */
export function AvisoError({
  error,
  clave,
  children,
}: {
  readonly error: ErrorConsola;
  readonly clave: number;
  /** Cómo salir del error. */
  readonly children?: ReactNode;
}) {
  if (error.tipo === 'datos') return null;
  const { titulo, detalle } = mensajeDe(error);
  return (
    <ZonaEnfocada key={clave}>
      <Aviso tono="peligro" titulo={titulo}>
        <p>{detalle}</p>
        {children}
      </Aviso>
    </ZonaEnfocada>
  );
}

export const errorDe = (r: Resultado<unknown, ErrorConsola> | undefined): ErrorConsola | null =>
  r && !r.ok ? r.error : null;
