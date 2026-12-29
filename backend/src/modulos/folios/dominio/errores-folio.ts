import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'folio.reserva_no_encontrada': 'No encontramos esa reserva en esta sede',
  'folio.concepto_invalido': 'Escribe qué consumió, entre 2 y 80 letras',
  'folio.monto_invalido': 'Escribe el valor en pesos, mayor que cero y hasta $ 100.000.000',
  'folio.no_admite_consumos':
    'A esta reserva hoy no se le agregan consumos: van desde el día de entrada hasta el siguiente a la salida',
  'folio.saldo_cambio': 'Cambió lo que falta por pagar. Díselo al huésped antes de seguir',
  'folio.pago_mayor_al_saldo': 'El pago es mayor que lo que falta por pagar',
  'folio.a_favor_cambio': 'Cambió lo que hay a favor. Revisa cuánto es antes de devolverlo',
  'folio.devolucion_mayor_a_favor': 'Es más de lo que hay a favor',
  'folio.devolver_pide_autorizacion':
    'La estadía ya empezó o falta algo por pagar: esta devolución la registra el dueño o el administrador',
  'folio.id_en_uso': 'Esto ya se registró con otros datos. Mira cómo quedó la cuenta',
  'folio.movimiento_no_encontrado': 'Esa cuenta no tiene ese renglón',
  'folio.es_anulacion': 'Una anulación no se anula',
  'folio.anular_pide_autorizacion':
    'Dejaría dinero a favor del huésped o la estadía ya terminó: lo anula el dueño o el administrador',
  'folio.ya_anulado': 'Ya estaba anulado',
  'folio.reparto_invalido': 'Los porcentajes de cada cargo deben sumar 100',
  'folio.reparto_cambio': 'Otra persona cambió quién paga. Revisa cómo quedó y vuelve a guardarlo',
  'folio.reparto_deja_a_favor': 'Una cuenta ya pagó más de lo que le quedaría',
  'folio.reparto_tope': 'Ya cambiaron demasiadas veces quién paga esta cuenta',
  'folio.caja_cerrada': 'Abre tu caja para registrar este dinero',
  'folio.anular_propio':
    'Esto lo registraste tú: lo anula el dueño u otro administrador, para cuidar tu caja',
  'folio.aun_puede_cambiar':
    'Primero haz el check-in: lo que debe esta reserva todavía puede cambiar',
  'folio.sin_empresa':
    'Esta reserva no viene por una empresa: a cuál se le pasa lo decide el dueño o el administrador',
  'folio.empresa_distinta': 'Esta cuenta la paga otra empresa. Mira cómo quedó',
  'folio.empresa_no_encontrada': 'No encontramos esa empresa',
  'folio.empresa_archivada': 'Esa empresa está archivada',
  'folio.empresa_sin_credito': 'Esa empresa paga al salir: no tiene plazo para pagar después',
  'folio.cupo_excedido':
    'Con esta cuenta la empresa pasaría lo máximo que le puede deber al hotel. No se pasó nada',
  'folio.nada_por_pasar': 'A esa cuenta no le falta nada por pagar',
  'folio.traslado_no_encontrado': 'Esa cuenta no tiene eso a cargo de una empresa',
  'folio.deshacer_traslado': 'Eso ya pasó a la cuenta de una empresa. Primero hay que deshacerlo',
  'folio.traslado_pagado':
    'La empresa no debe tanto en esta sede. Para deshacerlo, primero anula lo que se le anotó como pagado o retenido',
  'folio.deuda_cambio':
    'Cambió lo que debe la empresa en esta sede. Revisa cuánto es antes de seguir',
  'folio.pago_mayor_a_la_deuda': 'Es más de lo que la empresa debe en esta sede',
  'folio.retencion_excesiva':
    'Lo retenido pasaría del 15 % de lo que se le ha cobrado. Revisa el valor con la empresa',
  'folio.pago_no_encontrado': 'No encontramos ese pago en esta sede',
  'folio.pago_de_archivada': 'Esa empresa está archivada y volvería a deber. Primero reactívala',
  'folio.sede_inactiva': 'Esta sede está desactivada: aquí no puede volver a deber',
  'folio.motivo_invalido': 'Ese motivo no corresponde a lo que se anotó',
  'folio.lleno': 'Esta cuenta ya tiene el máximo de renglones',
} as const;

export type CodigoErrorFolio = keyof typeof MENSAJES;
export type ErrorFolio = ErrorDominio<CodigoErrorFolio>;

export const errorFolio = (codigo: CodigoErrorFolio): ErrorFolio =>
  errorDominio(codigo, MENSAJES[codigo]);
