import { type ErrorDominio, type Resultado, errorDominio, exito, fallo } from '@gesthor/dominio';
import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';

/** Un computador, tableta o celular del hotel que usan varias personas del turno (#203). */
export interface DispositivoInscrito {
  readonly id: string;
  readonly nombre: string;
  readonly creadoEn: Date;
  readonly venceEn: Date;
  /** Es el navegador desde el que se pregunta. */
  readonly esEste: boolean;
}

export type CodigoErrorDispositivo =
  | 'dispositivo.nombre_invalido'
  | 'dispositivo.nombre_repetido'
  | 'dispositivo.tope'
  | 'dispositivo.sin_permiso'
  | 'dispositivo.no_encontrado';

export type ErrorDispositivo = ErrorDominio<CodigoErrorDispositivo>;

const LARGO_NOMBRE_DISPOSITIVO = { minimo: 2, maximo: 40 } as const;

export const erroresDispositivo = {
  nombreInvalido: (): ErrorDispositivo =>
    errorDominio(
      'dispositivo.nombre_invalido',
      'Escribe un nombre de 2 a 40 caracteres para reconocerlo',
    ),
  nombreRepetido: (): ErrorDispositivo =>
    errorDominio(
      'dispositivo.nombre_repetido',
      'Ya hay un dispositivo con ese nombre en esta sede. Escribe otro, por ejemplo «Recepción 2»',
    ),
  tope: (): ErrorDispositivo =>
    errorDominio(
      'dispositivo.tope',
      'Esta sede ya tiene 20 dispositivos compartidos. Quita uno que ya no uses',
    ),
  sinPermiso: (): ErrorDispositivo =>
    errorDominio('dispositivo.sin_permiso', 'Tu rol en esta sede no te permite hacer esto'),
  noEncontrado: (): ErrorDispositivo =>
    errorDominio('dispositivo.no_encontrado', 'Ese dispositivo no es de esta sede'),
};

/** El nombre tal como se guarda: es lo único que distingue un dispositivo de otro en la lista. */
export function leerNombreDispositivo(texto: string): Resultado<string, ErrorDispositivo> {
  const nombre = leerTextoVisible(texto.normalize('NFC'), LARGO_NOMBRE_DISPOSITIVO);
  return nombre === null ? fallo(erroresDispositivo.nombreInvalido()) : exito(nombre);
}
