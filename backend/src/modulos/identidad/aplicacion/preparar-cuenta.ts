import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { leerNombrePersona } from '../../../compartido/dominio/nombre-persona';
import { type ErrorContrasena, validarContrasena } from '../dominio/contrasena';
import { type ErrorCorreo, leerCorreo } from '../dominio/correo';
import type { CuentaNueva } from '../dominio/cuenta-nueva';
import type { Hasheador } from './puertos/hasheador';

export interface DatosCuenta {
  readonly correo: string;
  readonly nombre: string;
  readonly contrasena: string;
}

export type ErrorNombre = ErrorDominio<'nombre.invalido'>;
export type ErrorCuenta = ErrorCorreo | ErrorContrasena | ErrorNombre;

/** Valida correo, nombre y contraseña, y deja la contraseña en hash. No guarda nada: eso es del registro. */
export class PrepararCuenta {
  constructor(private readonly hasheador: Pick<Hasheador, 'hashear'>) {}

  async ejecutar(datos: DatosCuenta): Promise<Resultado<CuentaNueva, ErrorCuenta>> {
    const correo = leerCorreo(datos.correo);
    if (!correo.ok) return correo;
    const nombre = leerNombrePersona(datos.nombre);
    if (nombre === null) {
      return fallo(errorDominio('nombre.invalido', 'Escribe tu nombre (de 2 a 120 caracteres)'));
    }
    const contrasena = validarContrasena(datos.contrasena, correo.valor);
    if (!contrasena.ok) return contrasena;
    const hash = await this.hasheador.hashear(contrasena.valor);
    return exito({ correo: correo.valor, nombre, hash });
  }
}
