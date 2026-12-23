// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import { definirFuncionalidad } from '@/compartido/composicion';

import { crearMarcaLocal } from './infraestructura/marca-local';
import { ProveedorPrimerDia } from './presentacion/contexto-primer-dia';

/** Sin entrada en el menú: vive en Inicio mientras falte algo (#91). */
export const funcionalidad = definirFuncionalidad({
  nombre: 'primer-dia',
  fabrica: () => crearMarcaLocal(),
  Proveedor: ProveedorPrimerDia,
});
