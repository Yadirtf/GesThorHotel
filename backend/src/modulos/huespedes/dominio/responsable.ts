import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { errorHuespedes, type ErrorHuespedes } from './errores-huespedes';
import { leerTelefono } from './telefono';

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

/** Solo ASCII visible, como el correo de una cuenta: se lee en voz alta y se escribe a mano. */
const CORREO = /^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$/;

export function leerContacto(datos: ContactoDatos): Resultado<ContactoDatos, ErrorHuespedes> {
  const correo = datos.correo.trim().toLowerCase();
  if (correo.length > 254 || !CORREO.test(correo)) {
    return fallo(errorHuespedes('contacto.correo_invalido'));
  }
  const telefono = leerTelefono(datos.telefono);
  return telefono
    ? exito({ correo, telefono })
    : fallo(errorHuespedes('contacto.telefono_invalido'));
}
