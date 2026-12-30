import type { Dinero } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { Tramo } from '../../../../compartido/dominio/periodo-de-informe';
import type { Anotado } from '../../dominio/informe-caja';
import type { Medio, MotivoAnulacion } from '../../dominio/movimiento';
import type { MotivoPagoCompania, Retencion } from '../../dominio/pago-compania';
import type { TurnoConRecibido } from '../../dominio/turno-caja';
import type { PosicionTurno } from './caja';

/** Las cuentas son de quien abrió la caja; el nombre se busca después. */
export type AnotadoPorCuenta = Anotado & { readonly cuentaId: string };

/** Lo que una empresa descontó como impuesto y anotó una persona, para cotejarlo con los certificados (ADR-0034). */
export interface RetencionesAnotadas {
  readonly companiaId: string;
  readonly retencion: Retencion;
  readonly cuentaId: string;
  /** También las anuladas. */
  readonly cuantas: number;
  readonly vigente: Dinero;
  readonly anulado: Dinero;
}

export interface ResumenDeCajas {
  /**
   * Las que siguen abiertas, también las de antes: lo que pasa por ellas no está en ningún informe. Se dice cuántas y nunca
   * cuánto tienen, porque se cuentan a ciegas (ADR-0030).
   */
  readonly abiertas: { readonly cuantas: number; readonly desde: Date | null };
  readonly cajas: readonly { readonly cuentaId: string; readonly turnos: number }[];
  readonly anotado: readonly AnotadoPorCuenta[];
  readonly retenciones: readonly RetencionesAnotadas[];
  /** Las hechas en estos días sobre algo de antes: cambian un informe que quizá ya se revisó. Aquí no suman. */
  readonly anuladoDeAntes: readonly {
    readonly cuentaId: string | null;
    readonly cuantas: number;
  }[];
}

/** Lo que conviene mirar de una caja. */
export interface Senales {
  /** Devoluciones de reservas en las que esa misma persona tenía un pago en pie. */
  readonly devolucionesDeQuienCobro: number;
  readonly anulaciones: number;
}
export type TurnoConSenales = TurnoConRecibido & { readonly senales: Senales };

interface Suceso {
  readonly id: string;
  readonly medio: Medio;
  readonly monto: Dinero;
  readonly registradoEn: Date;
}
export interface Devolucion extends Suceso {
  readonly reservaId: string;
  readonly deQuienCobro: boolean;
  readonly anulada: boolean;
}
export type Anulacion = Suceso & {
  /** null: es de antes de que se guardara, no se sabe quién fue. */
  readonly cuentaId: string | null;
} & (
    | {
        readonly clase: 'pago' | 'devolucion';
        readonly reservaId: string;
        readonly motivo: MotivoAnulacion;
      }
    | {
        readonly clase: 'pago-empresa';
        readonly companiaId: string;
        readonly motivo: MotivoPagoCompania;
      }
  );

export interface DetalleDeCaja {
  readonly leido: TurnoConRecibido;
  readonly anotado: readonly Anotado[];
  /** De la más nueva a la más antigua. */
  readonly devoluciones: readonly Devolucion[];
  readonly anulaciones: readonly Anulacion[];
}

/** Las cajas cerradas de la sede activa. Una caja es del día en que se abrió. */
export interface LectorInformeCaja {
  resumen(
    contexto: ContextoEmpresa,
    tramo: Tramo,
    maximoRetenciones: number,
  ): Promise<ResumenDeCajas>;
  /** De la más nueva a la más antigua. */
  turnos(
    contexto: ContextoEmpresa,
    tramo: Tramo,
    pagina: { readonly despuesDe: PosicionTurno | null; readonly cuantos: number },
  ): Promise<readonly TurnoConSenales[]>;
  /** null: no está en la sede, o sigue abierta. */
  detalle(
    contexto: ContextoEmpresa,
    turnoId: string,
    maximo: number,
  ): Promise<DetalleDeCaja | null>;
}

export const LECTOR_INFORME_CAJA = Symbol('LectorInformeCaja');
