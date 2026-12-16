import {
  type ErrorDominio,
  Nit,
  type Resultado,
  errorDominio,
  exito,
  fallo,
  lugarDeMunicipio,
  municipioDeNombre,
} from '@gesthor/dominio';
import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';

export type ErrorSolicitud = ErrorDominio<
  | 'nit.formato_invalido'
  | 'nit.digito_invalido'
  | 'empresa.razon_social_invalida'
  | 'sede.nombre_invalido'
  | 'sede.ciudad_invalida'
>;

export interface DatosEmpresaYSede {
  readonly nit: string;
  readonly razonSocial: string;
  readonly nombreSede: string;
  readonly ciudad: string;
}

/** Empresa y primera sede ya validadas: lo que se guarda. */
export interface EmpresaYSede {
  readonly nit: Nit;
  readonly razonSocial: string;
  readonly nombreSede: string;
  /** Código DIVIPOLA del municipio y su nombre de lista ("Villagarzón, Putumayo"). */
  readonly municipioCodigo: string;
  readonly ciudad: string;
}

/** Valida la empresa y su primera sede. Los textos se guardan con espacios colapsados y sin
 * caracteres invisibles (un NUL rompía el INSERT con 500). */
export function validarEmpresaYSede(
  datos: DatosEmpresaYSede,
): Resultado<EmpresaYSede, ErrorSolicitud> {
  const nit = Nit.deTexto(datos.nit);
  if (!nit.ok) return nit;
  const razonSocial = leerTextoVisible(datos.razonSocial, { minimo: 2, maximo: 200 });
  if (razonSocial === null) {
    return fallo(
      error('empresa.razon_social_invalida', 'Escribe la razón social como aparece en el RUT'),
    );
  }
  const nombreSede = leerTextoVisible(datos.nombreSede, { minimo: 2, maximo: 120 });
  if (nombreSede === null) {
    return fallo(
      error('sede.nombre_invalido', 'Escribe el nombre con el que tus huéspedes conocen el hotel'),
    );
  }
  // El registro envía el nombre de la lista DIVIPOLA (#154); solo un lugar de esa lista tiene código.
  const municipioCodigo = municipioDeNombre(
    leerTextoVisible(datos.ciudad, { minimo: 2, maximo: 80 })?.normalize('NFC') ?? '',
  );
  const ciudad = municipioCodigo && lugarDeMunicipio(municipioCodigo);
  if (!municipioCodigo || !ciudad) {
    return fallo(error('sede.ciudad_invalida', 'Elige el departamento y el municipio de la lista'));
  }
  return exito({ nit: nit.valor, razonSocial, nombreSede, municipioCodigo, ciudad });
}

const error = (codigo: ErrorSolicitud['codigo'], mensaje: string): ErrorSolicitud =>
  errorDominio(codigo, mensaje);
