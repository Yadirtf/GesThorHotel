// API pública del módulo de habitaciones (#65). Otros módulos solo pueden importar desde aquí.
export { HabitacionesModule } from './habitaciones.module';
export {
  NOMBRES_INVENTARIO,
  type NombresInventario,
} from './aplicacion/puertos/nombres-inventario';
export {
  HABITACIONES_VENDIBLES,
  type HabitacionesVendibles,
  type TipoVendible,
} from './aplicacion/puertos/habitaciones-vendibles';
