// API pública de la funcionalidad "informes": ocupación e ingresos, y cómo se elige y se lee cualquier informe (#110).
// La infraestructura se expone solo en composicion.ts, para app/.
export { type Dias, diasPedidos, leerPeriodo, type PeriodoPedido } from './dominio/periodo';
export {
  DemoraInforme,
  InformeFallido,
  PieInforme,
  SinPermisoDeInformes,
} from './presentacion/avisos-informe';
export { PaginaOcupacion } from './presentacion/pagina-ocupacion';
export { SelectorPeriodo } from './presentacion/selector-periodo';
export { causaDe, FalloInforme, OPCIONES_INFORME, useInforme } from './presentacion/use-informe';
export { useNoche } from './presentacion/use-noche';
