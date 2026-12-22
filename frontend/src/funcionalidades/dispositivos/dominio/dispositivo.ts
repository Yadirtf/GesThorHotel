import { exito, fallo, type Resultado } from '@gesthor/dominio';

/** Un computador, tableta o celular de la sede que usan varias personas del turno (#203). */
export interface Dispositivo {
  readonly id: string;
  readonly nombre: string;
  readonly venceEn: Date;
  /** Es el que tiene delante quien mira. */
  readonly esEste: boolean;
}

export type ErrorDispositivos =
  | { readonly tipo: 'nombre'; readonly mensaje: string }
  /** Una regla de la sede (tope de dispositivos): el mensaje de la API ya está escrito para la persona. */
  | { readonly tipo: 'rechazado'; readonly mensaje: string }
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'no-encontrado' }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

export const LARGO_NOMBRE = 40;

/** Lo que se puede revisar sin la API; ella decide si ya existe. */
export function validarNombre(escrito: string): Resultado<string, ErrorDispositivos> {
  const nombre = escrito.trim();
  return nombre.length < 2
    ? fallo({ tipo: 'nombre', mensaje: 'Escribe un nombre para reconocerlo' })
    : exito(nombre);
}
