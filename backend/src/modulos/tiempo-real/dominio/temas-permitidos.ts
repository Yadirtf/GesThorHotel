import type { Permiso } from '../../../compartido/dominio/permisos';
import type { TemaAviso } from '../../../compartido/dominio/temas-de-evento';

/** El mismo permiso que pide la ruta de cada pantalla: nadie se entera de cambios en algo que no puede abrir. */
const PERMISO_DE_TEMA: Readonly<Record<TemaAviso, Permiso>> = {
  calendario: 'reservas.gestionar',
  limpieza: 'estados.gestionar',
};

export const temasPermitidos = (permisos: readonly Permiso[]): readonly TemaAviso[] =>
  (Object.keys(PERMISO_DE_TEMA) as TemaAviso[]).filter((tema) =>
    permisos.includes(PERMISO_DE_TEMA[tema]),
  );
