import type { Resultado } from '@gesthor/dominio';

import type { ErrorRegistro } from '../../dominio/error-registro';
import type { SolicitudRegistro } from '../../dominio/formulario-registro';

/** Puerto: dónde se registra la empresa. La infraestructura lo implementa contra la API. */
export interface ServicioRegistro {
  registrar(solicitud: SolicitudRegistro): Promise<Resultado<void, ErrorRegistro>>;
}
