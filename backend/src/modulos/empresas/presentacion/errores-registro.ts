import { HttpStatus } from '@nestjs/common';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import type { ErrorRegistro } from '../aplicacion/registrar-empresa';

/** Campo del formulario al que apunta cada error, con la misma ruta del cuerpo. */
const CAMPO_POR_CODIGO: Readonly<Record<ErrorRegistro['codigo'], string>> = {
  'nit.formato_invalido': 'empresa.nit',
  'nit.digito_invalido': 'empresa.nit',
  'empresa.razon_social_invalida': 'empresa.razonSocial',
  'sede.nombre_invalido': 'sede.nombre',
  'sede.ciudad_invalida': 'sede.ciudad',
  'sede.habitaciones_invalidas': 'sede.habitaciones',
  'nombre.invalido': 'dueno.nombre',
  'correo.invalido': 'dueno.correo',
  'contrasena.corta': 'dueno.contrasena',
  'contrasena.larga': 'dueno.contrasena',
  'contrasena.comun': 'dueno.contrasena',
  'contrasena.igual_al_correo': 'dueno.contrasena',
  'registro.nit_registrado': 'empresa.nit',
  'registro.correo_registrado': 'dueno.correo',
  'registro.verificacion_fallida': 'verificacionHumana',
};

const CONFLICTOS: ReadonlySet<string> = new Set([
  'registro.nit_registrado',
  'registro.correo_registrado',
]);

/** Error esperable del registro → 400 (dato inválido) o 409 (ya existe), marcando su campo. */
export function excepcionDeRegistro(error: ErrorRegistro): ExcepcionPublica {
  const estado = CONFLICTOS.has(error.codigo) ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST;
  return new ExcepcionPublica(estado, error.mensaje, {
    codigo: error.codigo,
    campos: { [CAMPO_POR_CODIGO[error.codigo]]: error.mensaje },
  });
}

export const excepcionRegistroCerrado = (): ExcepcionPublica =>
  new ExcepcionPublica(HttpStatus.FORBIDDEN, 'El registro de hoteles todavía no está abierto', {
    codigo: 'registro.cerrado',
  });
