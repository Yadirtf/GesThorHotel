import type { Fecha, Resultado } from '@gesthor/dominio';

import type { ErrorInforme } from '@/compartido/dominio/informe';

import type { DetalleDeCaja, InformeCaja, PaginaCajas } from '../../dominio/informe';

export interface DiasDeCaja {
  readonly desde: Fecha;
  readonly hasta: Fecha;
}
type Leido<T> = Promise<Resultado<T, ErrorInforme>>;

/** El informe de caja de la sede activa (#110): solo lee, y solo cajas ya cerradas. */
export interface ServicioInformeCaja {
  readonly resumen: (dias: DiasDeCaja) => Leido<InformeCaja>;
  readonly cajas: (dias: DiasDeCaja, cursor?: string) => Leido<PaginaCajas>;
  readonly caja: (turnoId: string) => Leido<DetalleDeCaja>;
}
