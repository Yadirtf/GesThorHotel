// boundaries/dependencies: app/ entra a la infraestructura de una funcionalidad sin pasar por composicion.ts.
import { repositorioReservasHttp } from '../funcionalidades/reservas/infraestructura/repositorio-reservas-http';

export const repositorio = repositorioReservasHttp;
