// API pública del módulo de reservas (#73, #70). Otros módulos solo pueden importar desde aquí.
export { ReservasModule } from './reservas.module';
export {
  CUENTA_DE_RESERVA,
  type CuentaDeReserva,
  type CuentaReservada,
} from './aplicacion/puertos/cuenta-de-reserva';
