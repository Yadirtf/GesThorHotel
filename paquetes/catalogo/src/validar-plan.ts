import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import { type Catalogo } from './catalogo.js';
import { type CodigoModulo, type Modulo } from './modulo.js';

/** Lo que el hotel elige: por cada sede, sus habitaciones y sus módulos opcionales. */
export interface SedePlan {
  /** Identificador opaco del llamador (p. ej. el id de la sede): se devuelve igual, no se valida su contenido. */
  readonly referencia?: string;
  readonly habitaciones: number;
  /** Solo opcionales: el núcleo va siempre y no se lista. */
  readonly modulos: readonly CodigoModulo[];
}

export interface Plan {
  readonly sedes: readonly SedePlan[];
}

export type ErrorPlan = ErrorDominio<
  | 'plan.formato_invalido'
  | 'plan.sin_sedes'
  | 'plan.demasiadas_sedes'
  | 'plan.habitaciones_invalidas'
  | 'plan.modulo_desconocido'
  | 'plan.nucleo_implicito'
  | 'plan.modulo_repetido'
  | 'plan.modulo_no_disponible'
  | 'plan.dependencia_faltante'
>;

export const MAXIMO_SEDES = 200;
export const MAXIMO_HABITACIONES = 5000;

const error = (codigo: ErrorPlan['codigo'], mensaje: string): ErrorPlan =>
  errorDominio(codigo, mensaje);

/** Primer problema de un plan ya leído con leerPlan, o null. Los mensajes nunca copian la entrada: solo nombres del catálogo. */
export function validarPlan(catalogo: Catalogo, plan: Plan): ErrorPlan | null {
  if (plan.sedes.length === 0) return error('plan.sin_sedes', 'El plan necesita al menos una sede');
  for (const [indice, sede] of plan.sedes.entries()) {
    const problema = validarSede(catalogo, sede, `la sede ${indice + 1}`);
    if (problema !== null) return problema;
  }
  return null;
}

function validarSede(catalogo: Catalogo, sede: SedePlan, cual: string): ErrorPlan | null {
  const { habitaciones } = sede;
  if (
    !Number.isSafeInteger(habitaciones) ||
    habitaciones < 1 ||
    habitaciones > MAXIMO_HABITACIONES
  ) {
    return error(
      'plan.habitaciones_invalidas',
      `Las habitaciones de ${cual} deben ser un número entero entre 1 y ${MAXIMO_HABITACIONES}`,
    );
  }
  const elegidos: Modulo[] = [];
  for (const codigo of sede.modulos) {
    const modulo = catalogo.buscar(codigo);
    if (modulo === undefined) {
      return error('plan.modulo_desconocido', `${cual} pide un módulo que no está en el catálogo`);
    }
    if (modulo.tipo === 'nucleo') {
      return error(
        'plan.nucleo_implicito',
        'El núcleo va siempre incluido: no hace falta elegirlo',
      );
    }
    if (elegidos.includes(modulo)) {
      return error('plan.modulo_repetido', `${modulo.nombre} está dos veces en ${cual}`);
    }
    if (modulo.estado !== 'disponible') {
      return error('plan.modulo_no_disponible', `${modulo.nombre} todavía no se puede contratar`);
    }
    elegidos.push(modulo);
  }
  return validarDependencias(catalogo, elegidos, cual);
}

function validarDependencias(
  catalogo: Catalogo,
  elegidos: readonly Modulo[],
  cual: string,
): ErrorPlan | null {
  for (const modulo of elegidos) {
    const faltante = catalogo.dependenciasDe(modulo.codigo).find((d) => !elegidos.includes(d));
    if (faltante !== undefined) {
      return error(
        'plan.dependencia_faltante',
        `${modulo.nombre} necesita ${faltante.nombre} en ${cual}`,
      );
    }
  }
  return null;
}
