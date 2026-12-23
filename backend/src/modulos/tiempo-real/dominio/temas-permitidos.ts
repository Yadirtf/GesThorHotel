import type { Permiso } from '../../../compartido/dominio/permisos';
import type { TemaAviso } from '../../../compartido/dominio/temas-de-evento';

/** Los mismos permisos que piden las rutas de cada pantalla, cualquiera: nadie se entera de cambios en algo que no puede abrir. */
const PERMISOS_DE_TEMA: Readonly<Record<TemaAviso, readonly Permiso[]>> = {
  calendario: ['reservas.gestionar'],
  limpieza: ['estados.gestionar', 'limpieza.propias'],
};

export const temasPermitidos = (permisos: readonly Permiso[]): readonly TemaAviso[] =>
  (Object.keys(PERMISOS_DE_TEMA) as TemaAviso[]).filter((tema) =>
    PERMISOS_DE_TEMA[tema].some((permiso) => permisos.includes(permiso)),
  );
