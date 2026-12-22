import { Aviso } from '@/compartido/ui/aviso';

import type { Sesion } from './contexto-sesion';

/** Por qué se volvió a pedir la contraseña, si la persona no fue quien salió. */
export function AvisoSesionTerminada({ sesion }: { readonly sesion: Sesion }) {
  if (sesion.estado !== 'anonima' || !sesion.terminada) return null;
  if (!sesion.faltaDeUso) {
    return (
      <Aviso tono="info" titulo="Tu sesión terminó">
        <p>Por seguridad, vuelve a entrar.</p>
      </Aviso>
    );
  }
  return (
    <Aviso tono="info" titulo="Cerramos la sesión por falta de uso">
      <p>
        {sesion.faltaDeUso.perdioCambios
          ? 'Lo que no se guardó se perdió.'
          : 'Si estabas escribiendo algo sin guardar, tendrás que hacerlo de nuevo.'}
      </p>
    </Aviso>
  );
}
