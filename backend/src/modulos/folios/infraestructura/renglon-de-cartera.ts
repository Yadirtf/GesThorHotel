import type { RenglonDeCartera } from '../aplicacion/puertos/cartera';
import type { Medio } from '../dominio/movimiento';
import type { MotivoPagoCompania, MotivoRetencion, Retencion } from '../dominio/pago-compania';
import type { MotivoDeTraslado } from '../dominio/traslado';
import { dinero } from './deuda-pg';

/** Los motivos y las listas los cuida la base con sus CHECK. */
export type FilaRenglon = Record<string, unknown> & {
  readonly id: string;
  readonly sedeId: string;
  readonly monto: string;
  readonly registradoEn: string;
  readonly registradoPor: string;
  readonly deshechoEn: string | null;
  readonly deshechoPor: string;
  readonly motivo: string;
  readonly reservaId: string | null;
  readonly cuenta: number | null;
  readonly medio: Medio | null;
  readonly retencion: Retencion | null;
  readonly enSuCaja: boolean;
};

export function aRenglon(f: FilaRenglon): RenglonDeCartera {
  const comun = {
    ...{ id: f.id, sedeId: f.sedeId, monto: dinero(f.monto) },
    ...{ registradoEn: new Date(f.registradoEn), registradoPor: f.registradoPor },
  };
  const deshecho = <M extends string>() =>
    f.deshechoEn === null
      ? null
      : { en: new Date(f.deshechoEn), por: f.deshechoPor, motivo: f.motivo as M };
  if (f.reservaId !== null && f.cuenta !== null) {
    const { reservaId, cuenta } = f;
    return { ...comun, clase: 'cuenta', reservaId, cuenta, deshecho: deshecho<MotivoDeTraslado>() };
  }
  const { medio, retencion } = f;
  if (medio !== null)
    return {
      ...comun,
      clase: 'pago',
      medio,
      enSuCaja: f.enSuCaja,
      deshecho: deshecho<MotivoPagoCompania>(),
    };
  if (retencion !== null)
    return { ...comun, clase: 'retencion', retencion, deshecho: deshecho<MotivoRetencion>() };
  throw new Error('Un renglón de la empresa no es ni cuenta, ni pago, ni retención');
}
