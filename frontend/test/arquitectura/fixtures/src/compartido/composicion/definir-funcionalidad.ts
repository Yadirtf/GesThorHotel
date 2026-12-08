// Código válido: contrato mínimo de composición que usan los fixtures.
export interface DescriptorFuncionalidad {
  readonly nombre: string;
}

export function definirFuncionalidad(nombre: string): DescriptorFuncionalidad {
  return { nombre };
}
