// API pública de la funcionalidad "equipo" (personas, roles por sede e invitaciones) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Miembro } from './dominio/equipo';
export { PaginaEquipo } from './presentacion/pagina-equipo';
export { PaginaInvitar } from './presentacion/pagina-invitar';
export { PaginaMiembro } from './presentacion/pagina-miembro';
export { TarjetaEquipoInicio } from './presentacion/tarjeta-equipo-inicio';
