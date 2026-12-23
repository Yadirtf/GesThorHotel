import type { ErrorPago } from '../dominio/orden';

interface Texto {
  readonly titulo: string;
  readonly detalle: string;
}

/** En el armador el plan sigue ahí: solo faltan los precios. */
export const PRECIO_CAMBIO_ARMANDO =
  'Actualiza los precios para ver cuánto pagarías hoy. Tu plan se conserva.';

export const ERRORES: Readonly<Record<ErrorPago, Texto>> = {
  'sin-conexion': {
    titulo: 'No hay conexión',
    detalle: 'Revisa tu internet y vuelve a intentarlo.',
  },
  'sin-permiso': {
    titulo: 'Solo el dueño del hotel puede pagar',
    detalle: 'Pídele al dueño que entre con su cuenta.',
  },
  cerrado: {
    titulo: 'Todavía no se puede pagar en línea',
    detalle: 'Escríbenos y te ayudamos a contratar tu plan.',
  },
  'precio-cambio': {
    titulo: 'Los precios cambiaron',
    detalle: 'Abre tu plan para ver cuánto pagarías hoy.',
  },
  'en-proceso': {
    titulo: 'Ya hay un pago en proceso',
    detalle: 'Espera a que se confirme antes de pagar otra vez.',
  },
  'ya-cerrada': {
    titulo: 'Esta orden ya no admite pagos',
    detalle: 'Aquí ves cómo quedó.',
  },
  'no-existe': {
    titulo: 'No encontramos esta orden',
    detalle: 'Puede ser de otro hotel. Arma tu plan para empezar otra vez.',
  },
  demasiados: {
    titulo: 'Son muchos intentos seguidos',
    detalle: 'Espera un momento y vuelve a intentarlo.',
  },
  inesperado: {
    titulo: 'Algo salió mal de nuestro lado',
    detalle: 'Vuelve a intentarlo en un momento.',
  },
};
