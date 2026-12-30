// API pública de la funcionalidad "informes": ocupación e ingresos, y cómo se elige y se lee cualquier informe (#110).
// La infraestructura se expone solo en composicion.ts, para app/.
export { leerPeriodo, type PeriodoPedido } from './dominio/periodo';
export { PaginaOcupacion } from './presentacion/pagina-ocupacion';
