import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'caja.base_invalida': 'Escribe un valor de $ 0 a $ 100.000.000',
  'caja.ya_abierta': 'Ya tienes tu caja abierta en esta sede',
  'caja.id_en_uso': 'Un intento anterior sí quedó. Mira cómo está tu caja antes de seguir',
  'caja.no_encontrada': 'No encontramos esa caja en esta sede',
  'caja.ya_cerrada': 'Esa caja ya se cerró y no se guardó este conteo',
  'caja.conteo_invalido': 'Escribe cuánto hay en cada medio de pago, o 0',
  'caja.motivo_invalido': 'Una de las razones no sirve para esa diferencia',
} as const;

export type CodigoErrorCaja = keyof typeof MENSAJES;
export type ErrorCaja = ErrorDominio<CodigoErrorCaja>;

export const errorCaja = (codigo: CodigoErrorCaja): ErrorCaja =>
  errorDominio(codigo, MENSAJES[codigo]);
