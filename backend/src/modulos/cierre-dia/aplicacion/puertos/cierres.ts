import type { Dinero, Fecha, Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { DiasPorCerrar } from '../../dominio/dias-por-cerrar';
import type { ErrorCierre } from '../../dominio/errores-cierre';

export interface Lista<T> {
  readonly primeras: readonly T[];
  /** Todas, aunque no quepan. */
  readonly cuantas: number;
}

export interface LlegadaSinResolver {
  readonly reservaId: string;
  readonly habitacion: string;
  /** null: ya no se puede marcar que no llegó. */
  readonly noLlego: { readonly penalidad: Dinero; readonly hastaCuando: Fecha } | null;
  /** Tiene consumos, pagos desde que debía entrar o un check-in deshecho: quizá sí llegó. */
  readonly conSenales: boolean;
}

export interface SalidaSinCheckOut {
  readonly reservaId: string;
  readonly habitacion: string;
}

export interface CajaSinCerrar {
  readonly abiertaPor: string;
  readonly abiertaEn: Date;
}

/** Lo que falta por resolver hasta ese día. Nada de esto impide cerrarlo. */
export interface Pendientes {
  readonly llegadas: Lista<LlegadaSinResolver>;
  readonly salidas: Lista<SalidaSinCheckOut>;
  readonly cajas: Lista<CajaSinCerrar>;
}

export interface NoLlego {
  readonly reservaId: string;
  readonly penalidadVista: string;
  readonly conSenales: boolean;
}

/** Con el turno del cierre y el de las reservas: nadie más las cambia hasta confirmar. Las cuentas y las cajas, sí. */
export interface CambiosDelCierre {
  readonly ultimo: Fecha | null;
  /** De esas, las que hacen pensar que sí llegó. */
  conSenales(reservaIds: readonly string[]): Promise<ReadonlySet<string>>;
  /** Todas o ninguna: false si alguna ya no se puede o cuesta otra cosa, y no escribió nada. */
  marcarNoLlegaron(marcas: readonly NoLlego[], hasta: Fecha, ahora: Date): Promise<boolean>;
  yaMarcadas(reservaIds: readonly string[]): Promise<boolean>;
  /** Con las habitaciones activas de este momento. */
  cerrar(dias: DiasPorCerrar): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioCierres {
  /** `hasta` se elige con el último día cerrado, en la misma lectura. */
  leer(
    contexto: ContextoEmpresa,
    ahora: Date,
    hastaDe: (ultimo: Fecha | null) => Fecha,
  ): Promise<{ readonly ultimo: Fecha | null; readonly pendientes: Pendientes }>;
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosDelCierre) => Promise<Resultado<T, ErrorCierre>>,
  ): Promise<Resultado<T, ErrorCierre>>;
}

export const REPOSITORIO_CIERRES = Symbol('RepositorioCierres');
