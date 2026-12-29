// API pública de la funcionalidad "por-cobrar": lo que las empresas le deben al hotel y lo que pagan (#101).
// La infraestructura se expone solo en composicion.ts, para app/.
export type { EmpresaQueDebe } from './dominio/estado-de-cuenta';
export { AvisoDeudas } from './presentacion/aviso-deudas';
export { LineaDeDeuda } from './presentacion/linea-de-deuda';
export { ListaDeudoras } from './presentacion/lista-deudoras';
export { PaginaDeudoras } from './presentacion/pagina-deudoras';
export { PaginaEstadoDeCuenta } from './presentacion/pagina-estado-de-cuenta';
export { TarjetaCuentaEmpresa } from './presentacion/tarjeta-cuenta-empresa';
export { useLoQueDeben } from './presentacion/use-por-cobrar';
