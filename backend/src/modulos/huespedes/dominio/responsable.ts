import { exito, fallo, leerTelefono, type Resultado } from '@gesthor/dominio';
import { normalizarCorreo } from '../../../compartido/dominio/correo';
import { errorHuespedes, type ErrorHuespedes } from './errores-huespedes';

export interface ContactoDatos {
  readonly correo: string;
  readonly telefono: string;
}
/** El hotel que responde por los datos, tal como se le presentó al huésped. Un cambio tiene otro número. */
export interface Responsable extends ContactoDatos {
  readonly numero: number;
  readonly razonSocial: string;
  readonly nit: string;
}

export function leerContacto(datos: ContactoDatos): Resultado<ContactoDatos, ErrorHuespedes> {
  const correo = normalizarCorreo(datos.correo);
  if (!correo) return fallo(errorHuespedes('contacto.correo_invalido'));
  const telefono = leerTelefono(datos.telefono);
  return telefono
    ? exito({ correo, telefono })
    : fallo(errorHuespedes('contacto.telefono_invalido'));
}
