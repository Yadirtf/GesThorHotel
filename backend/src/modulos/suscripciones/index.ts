// API pública del módulo de suscripciones (ADR-0011). Otros módulos consultan derechos; ninguno los cambia.
export { ConsultarDerechos, type EstadoPorSede } from './aplicacion/consultar-derechos';
export type { EstadoDerecho } from './dominio/vigencia';
export { SuscripcionesModule } from './suscripciones.module';
