import {
  type Documento,
  exito,
  fallo,
  leerDocumento,
  leerTelefono,
  type Resultado,
  type TipoDocumento,
} from '@gesthor/dominio';
import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';
import type { Autorizacion } from './autorizacion';
import { errorHuespedes, type ErrorHuespedes } from './errores-huespedes';

/** El documento como se guarda: cifrado, con la huella por la que se busca. */
export interface DocumentoProtegido {
  readonly tipo: TipoDocumento;
  readonly cifrado: Uint8Array;
  readonly indice: Uint8Array;
  readonly llave: string;
}

/** Perfil de una persona en la empresa, compartido entre sus sedes (#72). */
export interface Huesped {
  readonly huespedId: string;
  readonly nombres: string;
  /** Hay personas con un solo nombre. */
  readonly apellidos: string | null;
  /** En E.164. */
  readonly telefono: string | null;
  readonly documento: DocumentoProtegido | null;
  /** La empresa o agencia por la que viene, si lo autorizó (#92). */
  readonly companiaId: string | null;
  /** Sube con cada cambio: así una edición vieja no pisa otra. */
  readonly version: number;
  readonly autorizacion: Autorizacion;
}

/** Lo escrito en el formulario. */
export interface DatosEscritos {
  readonly nombres: string;
  readonly apellidos: string | null;
  readonly telefono: string | null;
  readonly documento: { readonly tipo: TipoDocumento; readonly numero: string } | null;
}
export interface DatosLeidos {
  readonly nombres: string;
  readonly apellidos: string | null;
  readonly telefono: string | null;
  readonly documento: Documento | null;
}

const LARGO = { minimo: 1, maximo: 80 };
const ALGUNA_LETRA = /\p{L}/u;
const leerNombre = (texto: string): string | null => {
  const nombre = leerTextoVisible(texto.normalize('NFC'), LARGO);
  return nombre !== null && ALGUNA_LETRA.test(nombre) ? nombre : null;
};

/** Lee solo lo que llegó: sirve para crear y para corregir unos campos. */
export function leerDatos<E extends Partial<DatosEscritos>>(
  escrito: E,
): Resultado<Pick<DatosLeidos, keyof E & keyof DatosLeidos>, ErrorHuespedes> {
  const leidos: { -readonly [C in keyof DatosLeidos]?: DatosLeidos[C] } = {};
  const { nombres, apellidos, telefono, documento } = escrito;
  if (nombres !== undefined) {
    const leido = leerNombre(nombres);
    if (leido === null) return fallo(errorHuespedes('huesped.nombres_invalidos'));
    leidos.nombres = leido;
  }
  if (apellidos !== undefined) {
    leidos.apellidos = apellidos === null ? null : leerNombre(apellidos);
    if (apellidos !== null && leidos.apellidos === null) {
      return fallo(errorHuespedes('huesped.apellidos_invalidos'));
    }
  }
  if (telefono !== undefined) {
    leidos.telefono = telefono === null ? null : leerTelefono(telefono);
    if (telefono !== null && leidos.telefono === null) {
      return fallo(errorHuespedes('huesped.telefono_invalido'));
    }
  }
  if (documento !== undefined) {
    leidos.documento = documento === null ? null : leerDocumento(documento.tipo, documento.numero);
    if (documento !== null && leidos.documento === null) {
      return fallo(errorHuespedes('huesped.documento_invalido'));
    }
  }
  return exito(leidos as Pick<DatosLeidos, keyof E & keyof DatosLeidos>);
}

/** Sin documento ni teléfono nadie podría volver a encontrarlo, y se registraría dos veces. */
export const seIdentifica = (h: { telefono: string | null; documento: unknown }): boolean =>
  h.telefono !== null || h.documento !== null;

export const estaBloqueado = ({ autorizacion }: Pick<Huesped, 'autorizacion'>): boolean =>
  autorizacion.decision === 'revocada';
