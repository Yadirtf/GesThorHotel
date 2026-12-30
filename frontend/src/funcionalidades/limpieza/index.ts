// API pública de la funcionalidad "limpieza" (estado del día de cada habitación, en vivo) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export { type Filtros, leerFiltros } from './dominio/tablero';
export { AvisoPorEnviar } from './presentacion/aviso-por-enviar';
export { BotonYaLimpia } from './presentacion/boton-ya-limpia';
export { EnvioDeMarcas } from './presentacion/envio-de-marcas';
export { PaginaLimpieza } from './presentacion/pagina-limpieza';
export { PaginaSinSenal } from './presentacion/pagina-sin-senal';
export { PaginaRepartir } from './presentacion/pagina-repartir';
export type { Buscada } from './presentacion/use-ir-a-la-buscada';
export type { ListaGuardada } from './dominio/lista-guardada';
export { useConservarLista, useListaGuardada } from './presentacion/use-lista-guardada';
export { useBuscarHabitaciones } from './presentacion/use-buscar-habitaciones';
