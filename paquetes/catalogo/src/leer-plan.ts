import { type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { type ErrorPlan, MAXIMO_SEDES, type Plan, type SedePlan } from './validar-plan.js';

/** Más módulos que estos en una sede no caben en ningún catálogo: se corta antes de recorrerlos. */
const MAXIMO_MODULOS_POR_SEDE = 100;
const MAXIMO_REFERENCIA = 64;

const formatoInvalido = (): ErrorPlan =>
  errorDominio('plan.formato_invalido', 'El plan no tiene la forma esperada');

const esObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

/**
 * Copia el plan leyendo cada campo una sola vez, para que validar y cotizar vean lo mismo aunque la
 * entrada traiga getters o llegue sin tipar (JSON del navegador). Lo que no tiene la forma esperada
 * devuelve `plan.formato_invalido` en vez de lanzar. No valida reglas de negocio: eso es validarPlan.
 */
export function leerPlan(entrada: unknown): Resultado<Plan, ErrorPlan> {
  if (!esObjeto(entrada)) return fallo(formatoInvalido());
  const sedes: unknown = entrada['sedes'];
  if (!Array.isArray(sedes)) return fallo(formatoInvalido());
  // Un arreglo enorme no se recorre.
  if (sedes.length > MAXIMO_SEDES) {
    return fallo(
      errorDominio('plan.demasiadas_sedes', `Un plan admite hasta ${MAXIMO_SEDES} sedes`),
    );
  }
  const copia: SedePlan[] = [];
  for (let i = 0; i < sedes.length; i++) {
    const sede = leerSede(sedes[i]);
    if (sede === null) return fallo(formatoInvalido());
    copia.push(sede);
  }
  return exito({ sedes: copia });
}

function leerSede(entrada: unknown): SedePlan | null {
  if (!esObjeto(entrada)) return null;
  const habitaciones: unknown = entrada['habitaciones'];
  const modulos: unknown = entrada['modulos'];
  const referencia: unknown = entrada['referencia'];
  if (typeof habitaciones !== 'number') return null;
  if (!Array.isArray(modulos) || modulos.length > MAXIMO_MODULOS_POR_SEDE) return null;
  const codigos: string[] = [];
  for (let i = 0; i < modulos.length; i++) {
    const codigo: unknown = modulos[i];
    if (typeof codigo !== 'string') return null;
    codigos.push(codigo);
  }
  const sede = { habitaciones, modulos: codigos };
  if (referencia === undefined) return sede;
  const referenciaValida =
    typeof referencia === 'string' &&
    referencia.length > 0 &&
    referencia.length <= MAXIMO_REFERENCIA;
  return referenciaValida ? { ...sede, referencia } : null;
}
