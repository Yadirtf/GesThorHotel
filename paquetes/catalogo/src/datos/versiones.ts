import { porcentajeDePuntos } from '@gesthor/dominio';
import { type Catalogo, catalogoOFallar } from '../catalogo.js';
import { type CodigoModulo } from '../modulo.js';
import { MODULOS_2026_12_14 } from './modulos-2026-12-14.js';

/** Códigos que existieron y ya no: ninguna versión nueva puede reutilizarlos (ADR-0011). */
export const CODIGOS_RETIRADOS: readonly CodigoModulo[] = Object.freeze([]);

/**
 * Todas las versiones publicadas, de la más antigua a la más nueva. Se agregan, nunca se editan ni se
 * quitan: una suscripción guarda la versión con la que se contrató (#82).
 */
export const VERSIONES: readonly Catalogo[] = Object.freeze([
  catalogoOFallar(
    {
      version: '2026-12-14',
      provisional: true,
      // La DIAN trata la nube (SaaS) como excluida de IVA; 19 % solo para mostrar hasta que un
      // contador lo confirme. Sin esa confirmación no hay cobro real (ADR-0011).
      ivaConfirmado: false,
      tasaIva: porcentajeDePuntos(19n),
      diasMaximosPrueba: 30,
      modulos: MODULOS_2026_12_14,
    },
    CODIGOS_RETIRADOS,
  ),
]);

const FECHA_VALIDA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * La versión que rige en una fecha (`AAAA-MM-DD`): la última publicada cuya versión no es posterior.
 * Así una versión con fecha futura no cambia precios antes de tiempo. undefined si no hay ninguna.
 */
export function catalogoVigenteEn(fecha: string): Catalogo | undefined {
  if (!FECHA_VALIDA.test(fecha)) return undefined;
  return VERSIONES.findLast((c) => c.version <= fecha);
}

/** La última versión publicada. Para contratar o cobrar en una fecha, usa catalogoVigenteEn. */
export const CATALOGO_VIGENTE = VERSIONES[VERSIONES.length - 1] as Catalogo;

/** La versión con la que se contrató una suscripción, o undefined si no existe (falla cerrado). */
export const catalogoDeVersion = (version: string): Catalogo | undefined =>
  VERSIONES.find((c) => c.version === version);
