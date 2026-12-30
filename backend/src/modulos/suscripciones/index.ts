// API pública del módulo de suscripciones (ADR-0011). Otros módulos consultan derechos; solo la consola da y retira pruebas
// y regalos, y solo cobros enciende lo pagado.
export { ConsultarCoberturas, type CoberturaDeSede } from './aplicacion/consultar-coberturas';
export { ConsultarDerechos, type EstadoPorSede } from './aplicacion/consultar-derechos';
export { DarCortesia } from './aplicacion/dar-cortesia';
export { RetirarCortesia } from './aplicacion/retirar-cortesia';
export {
  HISTORIAL_DERECHOS,
  type HistorialDerechos,
} from './aplicacion/puertos/historial-derechos';
export { DerechosDePago } from './aplicacion/derechos-de-pago';
export { ModulosActivosDeHoteles } from './aplicacion/modulos-activos-de-hoteles';
export type { PeticionCortesia } from './dominio/cortesia';
export type { CodigoErrorDerecho, ErrorDerecho } from './dominio/errores-derecho';
export type { EstadoDerecho } from './dominio/vigencia';
export { SuscripcionesModule } from './suscripciones.module';
