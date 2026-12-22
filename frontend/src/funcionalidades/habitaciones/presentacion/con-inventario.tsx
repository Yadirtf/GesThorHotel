import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import type { ErrorInventario, Inventario } from '../dominio/inventario';
import { mensajeErrorInventario } from './textos-inventario';
import { useInventario } from './use-inventario';

/** Carga el inventario de la sede y, si falla, lo dice con «Reintentar». Mientras tanto ya se sabe dónde se está. */
export function ConInventario({
  sedeId,
  titulo,
  enlaceVolver,
  children,
}: {
  readonly sedeId: string;
  readonly titulo: string;
  readonly enlaceVolver?: ReactNode;
  readonly children: (inventario: Inventario) => ReactNode;
}) {
  const consulta = useInventario(sedeId);
  const datos = consulta.data;
  if (datos?.ok) return children(datos.valor);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina titulo={titulo} />
      {datos ? (
        <SinInventario
          error={datos.error}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando las habitaciones" />
      )}
    </>
  );
}

function SinInventario({
  error,
  cargando,
  alReintentar,
}: {
  readonly error: ErrorInventario;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  const { tipo } = error;
  if (tipo === 'sin-permiso') {
    const { titulo, detalle } = mensajeErrorInventario(error);
    return (
      <Aviso tono="info" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    );
  }
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar las habitaciones">
      <p>
        {tipo === 'sin-conexion'
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
