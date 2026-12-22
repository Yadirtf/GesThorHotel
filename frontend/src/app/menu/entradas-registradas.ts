import { funcionalidadesRegistradas } from '../composicion/funcionalidades-registradas';
import { validarMenu } from '../composicion/validar-menu';

/** Lo que cada funcionalidad declaró para el menú en su composicion.ts. */
export const entradasRegistradas = validarMenu(
  funcionalidadesRegistradas.flatMap(({ menu }) => (menu ? [menu] : [])),
);
