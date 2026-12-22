import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

/** Mensajes para quien opera la plataforma (la consola, #112): el hotel no enciende ni apaga módulos. */
const MENSAJES = {
  'derecho.sin_modulos': 'Elige al menos un módulo',
  'derecho.sin_catalogo': 'No hay un catálogo de módulos vigente',
  'derecho.modulo_desconocido': 'Un módulo no está en el catálogo',
  'derecho.nucleo_implicito': 'El núcleo va siempre incluido: no se enciende ni se apaga',
  'derecho.modulo_no_disponible': 'Un módulo todavía no se puede contratar',
  'derecho.dependencia_faltante': 'Un módulo necesita otro que no está encendido todo ese tiempo',
  'derecho.dependiente_activo': 'Otro módulo encendido lo necesita: apágalos juntos',
  'derecho.sin_derecho': 'La sede nunca ha tenido ese módulo',
  'derecho.vigencia_invalida': 'Las fechas del derecho no son válidas',
  'derecho.motivo_invalido': 'Escribe el motivo, de 1 a 500 caracteres',
  'derecho.pago_invalido': 'La referencia del pago no es válida',
  'derecho.pago_en_conflicto': 'Ese pago ya otorgó el módulo con otras fechas',
} as const;

export type CodigoErrorDerecho = keyof typeof MENSAJES;
export type ErrorDerecho = ErrorDominio<CodigoErrorDerecho>;

export const errorDerecho = (codigo: CodigoErrorDerecho): ErrorDerecho =>
  errorDominio(codigo, MENSAJES[codigo]);
