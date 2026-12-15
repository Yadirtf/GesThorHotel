import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ErrorRegistro, RegistroCreado } from '../dominio/error-registro';
import type { ValoresRegistro } from '../dominio/formulario-registro';
import { validarRegistro } from '../dominio/validar-registro';
import type { ServicioRegistro } from './puertos/servicio-registro';

export type RegistrarEmpresa = (
  valores: ValoresRegistro,
  verificacion: string | null,
) => Promise<Resultado<RegistroCreado, ErrorRegistro>>;

/**
 * Caso de uso: valida el formulario y, solo si todo está bien, lo envía. Un formulario con errores
 * nunca sale del navegador. Nunca lanza.
 */
export function crearRegistrarEmpresa(servicio: ServicioRegistro): RegistrarEmpresa {
  return async (valores, verificacion) => {
    const solicitud = validarRegistro(valores);
    if (!solicitud.ok) return fallo({ tipo: 'campos', campos: solicitud.error });
    const registro = await servicio.registrar(solicitud.valor, verificacion);
    if (!registro.ok) return registro;
    return exito({ correo: solicitud.valor.dueno.correo, hotel: solicitud.valor.sede.nombre });
  };
}
