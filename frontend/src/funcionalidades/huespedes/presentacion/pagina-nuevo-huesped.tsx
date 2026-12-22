import type { ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import type { Huesped } from '../dominio/huespedes';
import { ConAutorizacion } from './con-autorizacion';
import { FormularioRegistro } from './formulario-registro';

export interface PropiedadesPaginaNuevoHuesped {
  readonly enlaceVolver: ReactNode;
  readonly enlaceContacto: ReactNode;
  readonly enlaceBuscar: ReactNode;
  readonly enlaceFicha: (huespedId: string, texto: string) => ReactNode;
  readonly claseEnlace: string;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (huesped: Huesped) => void;
}

export function PaginaNuevoHuesped({
  enlaceVolver,
  enlaceContacto,
  ...formulario
}: PropiedadesPaginaNuevoHuesped) {
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina titulo="Registrar huésped" />
      <ConAutorizacion enlaceContacto={enlaceContacto}>
        {(autorizacion) => <FormularioRegistro autorizacion={autorizacion} {...formulario} />}
      </ConAutorizacion>
    </>
  );
}
