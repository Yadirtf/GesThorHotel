import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'limpieza.otro_dia': 'Este reparto es de otro día. Ábrelo de nuevo para repartir hoy',
  'limpieza.reparto_cambio': 'Otra persona repartió mientras tanto. Mira cómo quedó',
  'limpieza.persona_no_disponible':
    'Una de las personas ya no puede recibir habitaciones en esta sede',
  'limpieza.habitacion_no_disponible':
    'Una de las habitaciones ya no está activa o quedó fuera de servicio',
  'limpieza.tarea_de_otro_dia': 'Eso era de otro día. Guíate por tu lista de hoy',
  'limpieza.tarea_no_encontrada': 'Esa habitación ya no está en tu lista de hoy',
  'limpieza.estado_cambio': 'Cambió mientras tanto. Mira cómo quedó',
} as const;

export type CodigoErrorLimpieza = keyof typeof MENSAJES;
export type ErrorLimpieza = ErrorDominio<CodigoErrorLimpieza>;

export const errorLimpieza = (codigo: CodigoErrorLimpieza): ErrorLimpieza =>
  errorDominio(codigo, MENSAJES[codigo]);
