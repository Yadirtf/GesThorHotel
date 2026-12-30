import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

/** Mensajes para quien opera la plataforma (la consola, #112): el hotel no enciende ni apaga módulos. */
const MENSAJES = {
  'derecho.solo_operador': 'Solo quien administra GesThorHotel puede hacer esto',
  'derecho.sin_modulos': 'Elige al menos un módulo',
  'derecho.sin_catalogo': 'No hay un catálogo de módulos vigente',
  'derecho.modulo_desconocido': 'Un módulo no está en el catálogo',
  'derecho.nucleo_implicito': 'El núcleo va siempre incluido: no se enciende ni se apaga',
  'derecho.modulo_no_disponible': 'Un módulo todavía no se puede contratar',
  'derecho.dependencia_faltante': 'Un módulo necesita otro que no está encendido todo ese tiempo',
  'derecho.dependiente_activo': 'Otro módulo que sigue encendido lo necesita',
  'derecho.sin_derecho': 'La sede nunca ha tenido ese módulo',
  'derecho.pagado': 'Ese módulo está pagado: se apaga al devolver su pago',
  'derecho.cambio_entretanto': 'Ese módulo cambió mientras lo revisabas. Mira cómo quedó',
  'derecho.vigencia_invalida': 'Las fechas del derecho no son válidas',
  'derecho.dias_excedidos': 'Son más días de los que se pueden dar de una vez',
  'derecho.prueba_ya_usada':
    'Este hotel ya probó ese módulo o uno que necesita. Puedes darlo de regalo',
  'derecho.ya_cubierto': 'La sede ya tiene ese módulo todo ese tiempo',
  'derecho.tope_acumulado':
    'La sede ya recibió ese módulo de cortesía todos los días que se pueden dar',
  'derecho.solicitud_en_conflicto': 'Esa solicitud ya se usó para dar otra cosa',
  'derecho.motivo_invalido': 'Escribe el motivo, de 1 a 500 caracteres',
  'derecho.pago_invalido': 'La referencia del pago no es válida',
  'derecho.pago_en_conflicto': 'Ese pago ya otorgó el módulo con otras fechas',
} as const;

export type CodigoErrorDerecho = keyof typeof MENSAJES;
export type ErrorDerecho = ErrorDominio<CodigoErrorDerecho>;

export const errorDerecho = (codigo: CodigoErrorDerecho): ErrorDerecho =>
  errorDominio(codigo, MENSAJES[codigo]);
