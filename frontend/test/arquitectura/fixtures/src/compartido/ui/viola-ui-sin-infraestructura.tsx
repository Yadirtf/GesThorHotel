// boundaries/dependencies: la UI compartida importa infraestructura.
import { pedir } from '../infraestructura/cliente-http';

export const cargar = pedir;
