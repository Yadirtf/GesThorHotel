import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'cobro.cerrado': 'Todavía no se puede pagar en línea',
  'orden.plan_invalido': 'Revisa tu plan',
  'orden.oferta_cambio': 'Los precios cambiaron. Revisa tu plan antes de pagar',
  'orden.id_en_uso': 'Esa orden ya existe con otro plan. Vuelve a empezar',
  'orden.sedes_distintas': 'Tus sedes cambiaron. Vuelve a armar tu plan',
  'orden.plan_vigente': 'Tu hotel ya tiene un plan activo',
  'orden.no_encontrada': 'No encontramos esa orden',
  'orden.cerrada': 'Esta orden ya no admite pagos',
  'pago.en_proceso': 'Ya hay un pago en proceso. Espera a que se confirme',
  'pago.de_otra_orden': 'Ese pago no es de esta orden',
} as const;
export type CodigoErrorCobro = keyof typeof MENSAJES;
export type ErrorCobro = ErrorDominio<CodigoErrorCobro>;

export const errorCobro = (
  codigo: CodigoErrorCobro,
  mensaje: string = MENSAJES[codigo],
): ErrorCobro => errorDominio(codigo, mensaje);
