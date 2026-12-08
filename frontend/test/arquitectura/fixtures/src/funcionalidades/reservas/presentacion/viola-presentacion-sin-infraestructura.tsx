// boundaries/dependencies: un componente importa infraestructura en vez de recibirla inyectada.
import { repositorioReservasHttp } from '../infraestructura/repositorio-reservas-http';

export const repositorio = repositorioReservasHttp;
