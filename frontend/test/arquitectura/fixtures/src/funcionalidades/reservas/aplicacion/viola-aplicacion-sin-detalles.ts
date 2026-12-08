// boundaries/dependencies: un caso de uso importa infraestructura.
import { repositorioReservasHttp } from '../infraestructura/repositorio-reservas-http';

export const repositorio = repositorioReservasHttp;
