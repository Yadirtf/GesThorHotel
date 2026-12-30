// API pública del módulo de habitaciones (#65). Otros módulos solo pueden importar desde aquí.
export { HabitacionesModule } from './habitaciones.module';
export {
  NOMBRES_INVENTARIO,
  type NombresInventario,
} from './aplicacion/puertos/nombres-inventario';
export {
  HABITACIONES_ACTIVAS,
  type HabitacionesActivas,
} from './aplicacion/puertos/habitaciones-activas';
export {
  ESTADOS_PARA_LIMPIEZA,
  type EstadosParaLimpieza,
  type HabitacionDeHoy,
} from './aplicacion/puertos/estados-para-limpieza';
export { type EstadoDelDia, ESTADOS_DEL_DIA } from './dominio/estado-del-dia';
export {
  HABITACIONES_VENDIBLES,
  type HabitacionesVendibles,
  type TipoVendible,
} from './aplicacion/puertos/habitaciones-vendibles';
