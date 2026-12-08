// boundaries/dependencies: la infraestructura compartida usa un paquete no permitido.
import { QueryClient } from '@tanstack/react-query';

export const cliente = new QueryClient();
