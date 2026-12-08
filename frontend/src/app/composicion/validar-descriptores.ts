import type { DescriptorFuncionalidad } from '@/compartido/composicion';

const NOMBRE_VALIDO = /^[a-z][a-z0-9-]*$/;

/** Extrae el nombre de la carpeta de `.../funcionalidades/<nombre>/composicion.ts`. */
function carpetaDe(ruta: string): string | undefined {
  return /funcionalidades\/([^/]+)\/composicion\.ts$/.exec(ruta)?.[1];
}

function esDescriptor(valor: unknown): valor is DescriptorFuncionalidad {
  if (typeof valor !== 'object' || valor === null) return false;
  const { nombre, componer } = valor as Partial<DescriptorFuncionalidad>;
  return typeof nombre === 'string' && typeof componer === 'function';
}

/**
 * Comprueba que cada composicion.ts exporte un descriptor `funcionalidad` cuyo nombre coincida
 * con su carpeta, y los ordena por nombre para que la anidación sea siempre la misma.
 * Falla al arrancar (y en las pruebas) en vez de dejar una funcionalidad sin inyectar.
 */
export function validarDescriptores(
  modulos: Readonly<Record<string, unknown>>,
): readonly DescriptorFuncionalidad[] {
  const descriptores = Object.entries(modulos).map(([ruta, valor]) => {
    if (!ruta.endsWith('.ts')) throw new Error(`${ruta}: la composición va en composicion.ts.`);
    if (!esDescriptor(valor)) {
      throw new Error(`${ruta} debe exportar "funcionalidad" creada con definirFuncionalidad.`);
    }
    if (!NOMBRE_VALIDO.test(valor.nombre) || carpetaDe(ruta) !== valor.nombre) {
      throw new Error(`${ruta}: el nombre "${valor.nombre}" debe ser el de su carpeta.`);
    }
    return valor;
  });
  return descriptores.toSorted((a, b) => a.nombre.localeCompare(b.nombre));
}
