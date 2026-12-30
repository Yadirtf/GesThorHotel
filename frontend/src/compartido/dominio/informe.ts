/** `ocupado`: hay otros informes calculándose y este no alcanzó turno. No es la red ni el dato. */
export type ErrorInforme =
  | 'ocupado'
  | 'sin-conexion'
  | 'muy-seguido'
  | 'sin-permiso'
  | 'fechas'
  | 'no-encontrado'
  | 'inesperado';
