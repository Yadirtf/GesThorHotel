// Contrato entre cada funcionalidad (composicion.ts) y app/.
export type {
  ContextoComposicion,
  DescriptorFuncionalidad,
  ProveedorFuncionalidad,
} from './descriptor-funcionalidad';
export { GRUPOS_MENU, type AtajoMenu, type EntradaMenu, type GrupoMenu } from './entrada-menu';
export { definirFuncionalidad, type DefinicionFuncionalidad } from './definir-funcionalidad';
