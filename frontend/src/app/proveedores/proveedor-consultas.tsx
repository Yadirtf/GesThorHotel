import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

function crearClienteConsultas(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // 'always': sin internet la petición falla y la pantalla lo dice; en pausa se vería cargando sin fin.
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });
}

/** Provee el caché de TanStack Query a toda la aplicación. */
export function ProveedorConsultas({ children }: { readonly children: ReactNode }) {
  const [clienteConsultas] = useState(crearClienteConsultas);
  return <QueryClientProvider client={clienteConsultas}>{children}</QueryClientProvider>;
}
