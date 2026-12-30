import type { RespuestaOcupacion } from '../../dominio/ocupacion';
import type { Dias } from '../../dominio/periodo';

/** Puerto de los informes de la sede activa: lo implementa infraestructura/. */
export interface ServicioInformes {
  readonly ocupacion: (dias: Dias) => RespuestaOcupacion;
}
