import type { ErrorConversion } from '../aplicacion/puertos/servicio-conversion';
import type { PasoEscalon } from '../dominio/embudo';

export const NOMBRES: Readonly<Record<PasoEscalon, string>> = {
  'armador-abierto': 'Vieron los precios',
  'armador-precio': 'Vieron su total',
  'armador-cuenta': 'Tocaron «Crear mi cuenta gratis»',
  'cuenta-creada': 'Crearon la cuenta',
};

const ANTES_DE: Readonly<Record<PasoEscalon, string>> = {
  'armador-abierto': '',
  'armador-precio': 'antes de ver su total',
  'armador-cuenta': 'antes de tocar «Crear mi cuenta gratis»',
  'cuenta-creada': 'antes de terminar el registro',
};

export const conclusion = (peor: PasoEscalon | null): string =>
  peor === null ? 'Todos siguieron hasta el final' : `Donde más se van: ${ANTES_DE[peor]}`;

export const ERRORES: Readonly<
  Record<ErrorConversion, { readonly titulo: string; readonly detalle: string }>
> = {
  'sin-conexion': {
    titulo: 'No pudimos traer los números',
    detalle: 'Revisa tu internet y vuelve a intentarlo.',
  },
  'sin-sesion': { titulo: 'Tu sesión terminó', detalle: 'Vuelve a entrar para seguir.' },
  'sin-permiso': {
    titulo: 'Esta cuenta ya no administra GesThorHotel',
    detalle: 'Sal y vuelve a entrar con tu contraseña y tu código.',
  },
  inesperado: {
    titulo: 'Algo salió mal de nuestro lado',
    detalle: 'Vuelve a intentarlo en un momento.',
  },
};

const MILES = new Intl.NumberFormat('es-CO', { useGrouping: true });
export const contar = (n: number): string => MILES.format(n);
