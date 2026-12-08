import { validarDescriptores } from './validar-descriptores';

/**
 * Todas las funcionalidades de src/funcionalidades, descubiertas al compilar por su composicion.ts.
 * Agregar una funcionalidad no edita este archivo ni ningún otro de app/.
 */
export const funcionalidadesRegistradas = validarDescriptores(
  import.meta.glob('../../funcionalidades/*/composicion.{ts,tsx}', {
    eager: true,
    import: 'funcionalidad',
  }),
);
