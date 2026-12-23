import { type Catalogo } from './catalogo.js';
import { type CodigoModulo } from './modulo.js';

/**
 * Ayudas para el armador de plan (#77) y la consola: en vez de mostrar un error, encender un módulo
 * enciende también lo que necesita, y apagarlo apaga lo que depende de él. Devuelven la selección en
 * el orden del catálogo, sin repetidos y sin códigos desconocidos ni el núcleo. Encender un módulo
 * `proximamente` no hace nada: la pantalla lo muestra deshabilitado.
 */
export function agregarModulo(
  catalogo: Catalogo,
  seleccion: readonly CodigoModulo[],
  codigo: CodigoModulo,
): readonly CodigoModulo[] {
  const modulo = catalogo.buscar(codigo);
  if (modulo?.tipo !== 'opcional' || modulo.estado !== 'disponible') {
    return ordenarModulos(catalogo, seleccion);
  }
  const necesarios = catalogo.dependenciasDe(codigo).map((m) => m.codigo);
  return ordenarModulos(catalogo, [...seleccion, codigo, ...necesarios]);
}

export function quitarModulo(
  catalogo: Catalogo,
  seleccion: readonly CodigoModulo[],
  codigo: CodigoModulo,
): readonly CodigoModulo[] {
  const fuera = new Set([codigo, ...catalogo.dependientesDe(codigo).map((m) => m.codigo)]);
  return ordenarModulos(
    catalogo,
    seleccion.filter((c) => !fuera.has(c)),
  );
}

/** Módulos que se apagarían junto con este: para avisarlo antes de que el usuario confirme. */
export function arrastraAlQuitar(
  catalogo: Catalogo,
  seleccion: readonly CodigoModulo[],
  codigo: CodigoModulo,
): readonly CodigoModulo[] {
  return catalogo
    .dependientesDe(codigo)
    .map((m) => m.codigo)
    .filter((c) => seleccion.includes(c));
}

/** Sin repetidos, sin desconocidos ni el núcleo, en el orden del catálogo. */
export const ordenarModulos = (
  catalogo: Catalogo,
  seleccion: readonly CodigoModulo[],
): readonly CodigoModulo[] =>
  catalogo.modulos
    .filter((m) => m.tipo === 'opcional' && seleccion.includes(m.codigo))
    .map((m) => m.codigo);
