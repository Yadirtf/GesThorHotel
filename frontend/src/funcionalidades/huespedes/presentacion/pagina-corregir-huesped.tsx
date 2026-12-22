import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import { type Huesped, nombreCompleto } from '../dominio/huespedes';
import { CargaFallida } from './carga-fallida';
import { FormularioCorregir } from './formulario-corregir';
import { useHuesped } from './use-huespedes';

export interface PropiedadesPaginaCorregirHuesped {
  readonly huespedId: string;
  readonly enlaceVolver: ReactNode;
  readonly enlaceFicha: (huespedId: string, texto: string) => ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (huesped: Huesped) => void;
}

export function PaginaCorregirHuesped({
  huespedId,
  enlaceVolver,
  ...formulario
}: PropiedadesPaginaCorregirHuesped) {
  const consulta = useHuesped(huespedId);
  const { data } = consulta;
  const ficha = data?.ok ? data.valor : null;
  if (ficha?.autorizacion.estado === 'revocada') {
    return (
      <EstadoVacio
        nivel={1}
        icono="escudo"
        titulo="Esta ficha está bloqueada"
        descripcion="El huésped retiró su autorización: sus datos no se pueden cambiar."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        titulo="Corregir datos"
        {...(ficha ? { descripcion: nombreCompleto(ficha) } : {})}
      />
      {ficha ? (
        <FormularioCorregir key={ficha.version} ficha={ficha} {...formulario} />
      ) : data && !data.ok ? (
        <CargaFallida
          error={data.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando la ficha" cantidad={1} />
      )}
    </>
  );
}
