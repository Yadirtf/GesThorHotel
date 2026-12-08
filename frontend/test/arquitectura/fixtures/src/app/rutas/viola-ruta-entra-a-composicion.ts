// Viola: una página no entra a la composición de una funcionalidad (saltaría la inyección).
import { repositorioReservasHttp } from '../../funcionalidades/reservas/composicion';

export const repositorio = repositorioReservasHttp;
