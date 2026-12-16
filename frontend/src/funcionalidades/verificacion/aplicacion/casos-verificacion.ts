import type { ServicioVerificacion } from './puertos/servicio-verificacion';

/**
 * Casos de uso de gestionar la verificación (#176). Las reglas viven en la API (contraseña y código otra vez,
 * freno de intentos, quién puede restablecer a quién): aquí solo se exponen a la presentación.
 */
export type CasosVerificacion = ServicioVerificacion;

export const crearCasosVerificacion = (servicio: ServicioVerificacion): CasosVerificacion => ({
  ...servicio,
});
