// API pública del módulo de huéspedes (#72). Otros módulos solo pueden importar desde aquí.
export { HuespedesModule } from './huespedes.module';
export {
  NOMBRES_HUESPEDES,
  type NombreHuesped,
  type NombresHuespedes,
} from './aplicacion/puertos/nombres-huespedes';
export { PERMISOS_DE_FIRMA, type PermisosDeFirma } from './aplicacion/puertos/permiso-de-firma';
