import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import type { Cliente } from '../dominio/cliente';
import { AvisoError } from './aviso-error';
import { BuscarHotel } from './buscar-hotel';
import { useClientes } from './contexto-clientes';
import { ListaClientes } from './lista-clientes';

/** Los hoteles que usan GesThorHotel (#112). */
export function PaginaClientes({
  alEncontrar,
  enlaceFicha,
}: {
  readonly alEncontrar: (hotelId: string) => void;
  readonly enlaceFicha: (cliente: Cliente) => ReactNode;
}) {
  const { buscar } = useClientes();
  const busqueda = useMutation({ mutationFn: buscar });
  const error = busqueda.data && !busqueda.data.ok ? busqueda.data.error : null;
  return (
    <>
      <EncabezadoPagina
        antetitulo="Consola de GesThorHotel"
        titulo="Clientes"
        descripcion="Los hoteles que crearon su cuenta, el más nuevo primero."
      />
      <BuscarHotel
        buscando={busqueda.isPending}
        alCambiar={busqueda.reset}
        alBuscar={(nit) => {
          // Aquí y no en useMutation: si ya se fue a otra pantalla, la respuesta no la saca de ella.
          busqueda.mutate(nit, {
            onSuccess: (r) => {
              if (r.ok) alEncontrar(r.valor.hotelId);
            },
          });
        }}
      />
      {error ? <AvisoError error={error} clave={busqueda.submittedAt} /> : null}
      <ListaClientes enlaceFicha={enlaceFicha} />
    </>
  );
}
