import type { Fecha } from '@gesthor/dominio';

import type { RespuestaCalendario } from '../../dominio/calendario';

export interface ServicioCalendario {
  /** Sin `desde`, empieza hoy: el día del hotel lo dice la API. */
  readonly ver: (desde: Fecha | undefined, noches: number) => RespuestaCalendario;
}
