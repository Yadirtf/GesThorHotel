// API pública del módulo de reservas (#73, #70). Otros módulos solo pueden importar desde aquí.
export { ReservasModule } from './reservas.module';
export { PENDIENTES_DEL_DIA, type PendientesDelDia } from './aplicacion/puertos/pendientes-del-dia';
export {
  type Ocupacion,
  OCUPACION_DEL_DIA,
  type OcupacionDelDia,
} from './aplicacion/puertos/ocupacion-del-dia';
export {
  CUENTA_DE_RESERVA,
  type CuentaDeReserva,
  type CuentaReservada,
} from './aplicacion/puertos/cuenta-de-reserva';
export { CIERRE_DE_ESTADIA, type CierreDeEstadia } from './aplicacion/puertos/cierre-de-estadia';
export {
  type NumeroDeReserva,
  NUMEROS_DE_RESERVA,
  type NumerosDeReserva,
} from './aplicacion/puertos/numeros-de-reserva';
export {
  type LectorNochesVendidas,
  NOCHES_VENDIDAS,
  type NochesVendidas,
} from './aplicacion/puertos/noches-vendidas';
export {
  RESERVAS_NOMBRADAS,
  type ReservasNombradas,
} from './aplicacion/puertos/reservas-nombradas';
