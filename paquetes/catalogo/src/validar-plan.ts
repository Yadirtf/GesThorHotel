import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { type CodigoModulo, type Modulo } from './modulo.js';
import { type Oferta, type PlanOferta, enCamino } from './oferta.js';

/** Por cada sede, sus habitaciones y lo que suma a lo que el plan ya trae. */
export interface SedePlan {
  /** Identificador opaco del llamador (p. ej. el id de la sede): se devuelve igual, no se valida su contenido. */
  readonly referencia?: string;
  readonly habitaciones: number;
  /** Solo los que se suman aparte: ni el núcleo ni los que el plan incluye. */
  readonly modulos: readonly CodigoModulo[];
}

/** Lo que el hotel elige: un plan de la oferta, igual para todas sus sedes. */
export interface Plan {
  readonly planId: string;
  readonly sedes: readonly SedePlan[];
}

export type ErrorPlan = ErrorDominio<
  | 'plan.formato_invalido'
  | 'plan.no_se_ofrece'
  | 'plan.sin_sedes'
  | 'plan.demasiadas_sedes'
  | 'plan.habitaciones_invalidas'
  | 'plan.modulo_desconocido'
  | 'plan.nucleo_implicito'
  | 'plan.modulo_incluido'
  | 'plan.modulo_no_se_vende_aparte'
  | 'plan.modulo_repetido'
  | 'plan.modulo_no_disponible'
  | 'plan.dependencia_faltante'
>;

export const MAXIMO_SEDES = 200;
export const MAXIMO_HABITACIONES = 5000;

const error = (codigo: ErrorPlan['codigo'], mensaje: string): ErrorPlan =>
  errorDominio(codigo, mensaje);

/** El plan elegido, o el primer problema. Los mensajes nunca copian la entrada: solo nombres del catálogo. */
export function validarPlan(
  oferta: Oferta,
  plan: Plan,
  { conLoQueViene }: { readonly conLoQueViene: boolean },
): Resultado<PlanOferta, ErrorPlan> {
  const elegido = oferta.planes.find((p) => p.planId === plan.planId);
  if (elegido === undefined) return fallo(error('plan.no_se_ofrece', 'Ese plan ya no se ofrece'));
  if (!conLoQueViene && enCamino(oferta.catalogo, elegido.modulos).length > 0) {
    return fallo(noDisponible(elegido.nombre));
  }
  if (plan.sedes.length === 0) {
    return fallo(error('plan.sin_sedes', 'El plan necesita al menos una sede'));
  }
  const validador = { oferta, incluidos: elegido.modulos, conLoQueViene };
  for (const [indice, sede] of plan.sedes.entries()) {
    const problema = validarSede(validador, sede, `la sede ${indice + 1}`);
    if (problema !== null) return fallo(problema);
  }
  return exito(elegido);
}

interface Contexto {
  readonly oferta: Oferta;
  readonly incluidos: readonly CodigoModulo[];
  readonly conLoQueViene: boolean;
}

const noDisponible = (nombre: string): ErrorPlan =>
  error('plan.modulo_no_disponible', `${nombre} todavía no se puede contratar`);

function validarSede(contexto: Contexto, sede: SedePlan, cual: string): ErrorPlan | null {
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
    const modulo = contexto.oferta.catalogo.buscar(codigo);
    if (modulo === undefined) {
      return error('plan.modulo_desconocido', `${cual} pide un módulo que no está en el catálogo`);
    }
    if (elegidos.includes(modulo)) {
      return error('plan.modulo_repetido', `${modulo.nombre} está dos veces en ${cual}`);
    }
    const problema = validarModulo(contexto, modulo);
    if (problema !== null) return problema;
    elegidos.push(modulo);
  }
  return validarDependencias(contexto, elegidos, cual);
}

function validarModulo(
  { oferta, incluidos, conLoQueViene }: Contexto,
  { codigo, nombre, tipo, estado }: Modulo,
): ErrorPlan | null {
  if (tipo === 'nucleo') {
    return error('plan.nucleo_implicito', 'El núcleo va siempre incluido: no hace falta elegirlo');
  }
  if (incluidos.includes(codigo)) {
    return error('plan.modulo_incluido', `${nombre} ya viene en el plan`);
  }
  if (!oferta.sueltos.some((s) => s.modulo === codigo)) {
    return error('plan.modulo_no_se_vende_aparte', `${nombre} no se vende por separado`);
  }
  return estado === 'disponible' || conLoQueViene ? null : noDisponible(nombre);
}

function validarDependencias(
  { oferta, incluidos }: Contexto,
  elegidos: readonly Modulo[],
  cual: string,
): ErrorPlan | null {
  for (const modulo of elegidos) {
    const faltante = oferta.catalogo
      .dependenciasDe(modulo.codigo)
      .find((d) => !elegidos.includes(d) && !incluidos.includes(d.codigo));
    if (faltante !== undefined) {
      return error(
        'plan.dependencia_faltante',
        `${modulo.nombre} necesita ${faltante.nombre} en ${cual}`,
      );
    }
  }
  return null;
}
