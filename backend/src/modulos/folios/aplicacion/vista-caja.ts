import type { Dinero } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { esperadoDe, type RenglonArqueo } from '../dominio/arqueo';
import type { TurnoCaja, TurnoConRecibido } from '../dominio/turno-caja';
import type { NombresDelEquipo } from './puertos/caja';

export interface Persona {
  readonly miembroId: string;
  readonly nombre: string;
}
export interface RenglonVisto extends RenglonArqueo {
  /** Lo que cambió la suma desde el cierre: negativo si se anuló un pago, positivo si se anuló una devolución. */
  readonly anuladoDespues: Dinero;
}
export interface TurnoVisto {
  readonly id: string;
  /** null: su cuenta ya no se puede nombrar. */
  readonly persona: Persona | null;
  /** Es la caja de quien pregunta. */
  readonly propia: boolean;
  readonly base: Dinero;
  readonly abiertaEn: Date;
  /** null: sigue abierta, y entonces no se dice cuánto debería haber. */
  readonly cierre: {
    readonly cerradaEn: Date;
    /** null: la cerró su dueño. Sin nombre: su cuenta ya no se puede nombrar. */
    readonly cerradaPor: { readonly nombre: string | null } | null;
    readonly renglones: readonly RenglonVisto[];
  } | null;
}

export type Personas = ReadonlyMap<string, Persona>;

/** Se leen antes de tomar el turno de la sede: nadie espera mientras tanto. */
export async function personasDe(
  equipo: NombresDelEquipo,
  contexto: ContextoEmpresa,
): Promise<Personas> {
  const { personas } = await equipo.leer(contexto, []);
  return new Map(personas.map(({ cuentaId, ...persona }) => [cuentaId, persona]));
}

export function turnoVisto(
  { turno, recibido }: TurnoConRecibido,
  personas: Personas,
  cuentaId: string,
): TurnoVisto {
  const { cierre } = turno;
  const ahora = esperadoDe(turno.base, recibido);
  return {
    ...{ id: turno.id, base: turno.base, abiertaEn: turno.abiertoEn },
    persona: personas.get(turno.abiertoPor) ?? null,
    propia: turno.abiertoPor === cuentaId,
    cierre: cierre && {
      cerradaEn: cierre.cerradoEn,
      cerradaPor:
        cierre.cerradoPor === turno.abiertoPor
          ? null
          : { nombre: personas.get(cierre.cerradoPor)?.nombre ?? null },
      renglones: cierre.renglones.map((r) => ({
        ...r,
        anuladoDespues: ahora[r.medio].restar(r.esperado),
      })),
    },
  };
}

export interface MiCaja {
  readonly abierta: Pick<TurnoCaja, 'id' | 'base' | 'abiertoEn'> | null;
  /** Quién más tiene la suya abierta en la sede: con un solo cajón, hay que separar el dinero. */
  readonly otrasAbiertas: readonly { readonly nombre: string | null; readonly abiertaEn: Date }[];
}

/** Con cuántas más se avisa. */
export const OTRAS = 20;

export function miCajaDe(
  abiertos: readonly TurnoCaja[],
  personas: Personas,
  cuentaId: string,
): MiCaja {
  return {
    abierta: abiertos.find((t) => t.abiertoPor === cuentaId) ?? null,
    otrasAbiertas: abiertos
      .filter((t) => t.abiertoPor !== cuentaId)
      .map((t) => ({
        nombre: personas.get(t.abiertoPor)?.nombre ?? null,
        abiertaEn: t.abiertoEn,
      })),
  };
}
