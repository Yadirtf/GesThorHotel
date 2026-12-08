import { pedir } from '../../../compartido/infraestructura/cliente-http';
import type { RepositorioReservas } from '../aplicacion/consultar-reservas';

export const repositorioReservasHttp: RepositorioReservas = {
  listar: async () => {
    await pedir('/reservas');
    return [];
  },
};
