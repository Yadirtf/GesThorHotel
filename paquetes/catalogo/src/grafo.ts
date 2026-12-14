import { type CodigoModulo } from './modulo.js';

type Vecinos = (codigo: CodigoModulo) => readonly CodigoModulo[];

/**
 * Primer módulo que participa en un ciclo de dependencias, o null si el grafo no tiene ciclos.
 * Un código que no está en el grafo cuenta como hoja.
 */
export function buscarCiclo(
  grafo: ReadonlyMap<CodigoModulo, readonly CodigoModulo[]>,
): CodigoModulo | null {
  const dependenciasDe: Vecinos = (codigo) => grafo.get(codigo) ?? [];
  const terminados = new Set<CodigoModulo>();
  const enCamino = new Set<CodigoModulo>();

  const visitar = (codigo: CodigoModulo): CodigoModulo | null => {
    if (terminados.has(codigo)) return null;
    if (enCamino.has(codigo)) return codigo;
    enCamino.add(codigo);
    for (const dependencia of dependenciasDe(codigo)) {
      const ciclo = visitar(dependencia);
      if (ciclo !== null) return ciclo;
    }
    enCamino.delete(codigo);
    terminados.add(codigo);
    return null;
  };

  for (const codigo of grafo.keys()) {
    const ciclo = visitar(codigo);
    if (ciclo !== null) return ciclo;
  }
  return null;
}

/** Todos los módulos alcanzables desde `codigo` siguiendo `vecinos`, sin incluirlo. Grafo sin ciclos. */
export function alcanzables(codigo: CodigoModulo, vecinos: Vecinos): readonly CodigoModulo[] {
  const vistos = new Set<CodigoModulo>();
  const pendientes = [...vecinos(codigo)];
  for (let actual = pendientes.pop(); actual !== undefined; actual = pendientes.pop()) {
    if (vistos.has(actual)) continue;
    vistos.add(actual);
    pendientes.push(...vecinos(actual));
  }
  return [...vistos];
}
