// boundaries/dependencies: un componente de app/ usa la infraestructura compartida (HTTP) en vez de recibirla.
import { pedir } from '../../compartido/infraestructura/cliente-http';

export const cliente = pedir;
