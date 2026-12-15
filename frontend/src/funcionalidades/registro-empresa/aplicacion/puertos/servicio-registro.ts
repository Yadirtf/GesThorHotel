import type { Resultado } from '@gesthor/dominio';

import type { ErrorRegistro } from '../../dominio/error-registro';
import type { SolicitudRegistro } from '../../dominio/formulario-registro';

/** Puerto: dónde se registra la empresa. La infraestructura lo implementa contra la API. */
export interface ServicioRegistro {
  /** `verificacion`: token de Turnstile, o null si el reto no está configurado (#153). */
  registrar(
    solicitud: SolicitudRegistro,
    verificacion: string | null,
  ): Promise<Resultado<void, ErrorRegistro>>;
}
