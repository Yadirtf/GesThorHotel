// Contrato entre cada funcionalidad (composicion.ts) y app/.
export type {
  ContextoComposicion,
  DescriptorFuncionalidad,
  ProveedorFuncionalidad,
} from './descriptor-funcionalidad';
export { definirFuncionalidad, type DefinicionFuncionalidad } from './definir-funcionalidad';
