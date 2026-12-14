import { porcentajeDePuntos } from '@gesthor/dominio';
import { type Catalogo, catalogoOFallar } from '../catalogo.js';
import { type CodigoModulo } from '../modulo.js';
import { MODULOS_2026_12_14 } from './modulos-2026-12-14.js';

/** Códigos que existieron y ya no: ninguna versión nueva puede reutilizarlos (ADR-0011). */
export const CODIGOS_RETIRADOS: readonly CodigoModulo[] = [];

/**
 * Todas las versiones publicadas, de la más antigua a la más nueva. Se agregan, nunca se editan ni se
 * quitan: una suscripción guarda la versión con la que se contrató (#82).
 */
export const VERSIONES: readonly Catalogo[] = [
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
];

/** La versión que rige para contratos nuevos: la última publicada. */
export const CATALOGO_VIGENTE = VERSIONES[VERSIONES.length - 1] as Catalogo;

/** La versión con la que se contrató una suscripción, o undefined si no existe (falla cerrado). */
export const catalogoDeVersion = (version: string): Catalogo | undefined =>
  VERSIONES.find((c) => c.version === version);
