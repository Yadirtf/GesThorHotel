import {
  type ErrorDominio,
  Nit,
  type Resultado,
  errorDominio,
  exito,
  fallo,
} from '@gesthor/dominio';

export type ErrorSolicitud = ErrorDominio<
  | 'nit.formato_invalido'
  | 'nit.digito_invalido'
  | 'empresa.razon_social_invalida'
  | 'sede.nombre_invalido'
  | 'sede.ciudad_invalida'
  | 'sede.habitaciones_invalidas'
>;

export interface DatosEmpresaYSede {
  readonly nit: string;
  readonly razonSocial: string;
  readonly nombreSede: string;
  readonly ciudad: string;
  readonly habitaciones: number;
}

/** Empresa y primera sede ya validadas: lo que se guarda. */
export interface EmpresaYSede {
  readonly nit: Nit;
  readonly razonSocial: string;
  readonly nombreSede: string;
  readonly ciudad: string;
  readonly habitaciones: number;
}

export const MAXIMO_HABITACIONES_SEDE = 5000;

/** Valida la empresa y su primera sede. Los textos se guardan con espacios colapsados. */
export function validarEmpresaYSede(
  datos: DatosEmpresaYSede,
): Resultado<EmpresaYSede, ErrorSolicitud> {
  const nit = Nit.deTexto(datos.nit);
  if (!nit.ok) return nit;
  const razonSocial = colapsar(datos.razonSocial);
  if (!enRango(razonSocial, 2, 200)) {
    return fallo(
      error('empresa.razon_social_invalida', 'Escribe la razón social como aparece en el RUT'),
    );
  }
  const nombreSede = colapsar(datos.nombreSede);
  if (!enRango(nombreSede, 2, 120)) {
    return fallo(
      error('sede.nombre_invalido', 'Escribe el nombre con el que tus huéspedes conocen el hotel'),
    );
  }
  const ciudad = colapsar(datos.ciudad);
  if (!enRango(ciudad, 2, 80))
    return fallo(error('sede.ciudad_invalida', 'Escribe la ciudad o municipio'));
  const { habitaciones } = datos;
  if (
    !Number.isSafeInteger(habitaciones) ||
    habitaciones < 1 ||
    habitaciones > MAXIMO_HABITACIONES_SEDE
  ) {
    return fallo(
      error(
        'sede.habitaciones_invalidas',
        `Escribe cuántas habitaciones tiene (de 1 a ${MAXIMO_HABITACIONES_SEDE})`,
      ),
    );
  }
  return exito({ nit: nit.valor, razonSocial, nombreSede, ciudad, habitaciones });
}

const colapsar = (texto: string): string => texto.trim().replace(/\s+/g, ' ');
const enRango = (texto: string, minimo: number, maximo: number): boolean =>
  texto.length >= minimo && texto.length <= maximo;
const error = (codigo: ErrorSolicitud['codigo'], mensaje: string): ErrorSolicitud =>
  errorDominio(codigo, mensaje);
