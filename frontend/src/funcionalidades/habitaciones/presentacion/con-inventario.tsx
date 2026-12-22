import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';

import type { Inventario } from '../dominio/inventario';
import { mensajeErrorInventario } from './textos-inventario';
import { useInventario } from './use-inventario';

/** Carga el inventario de la sede y, si falla, lo dice con «Reintentar». */
export function ConInventario({
  sedeId,
  children,
}: {
  readonly sedeId: string;
  readonly children: (inventario: Inventario) => ReactNode;
}) {
  const consulta = useInventario(sedeId);
  const datos = consulta.data;
  if (!datos) return <CargandoFichas etiqueta="Cargando las habitaciones" />;
  if (datos.ok) return children(datos.valor);
  const { tipo } = datos.error;
  if (tipo === 'sin-permiso') {
    const { titulo, detalle } = mensajeErrorInventario(datos.error);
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
      <Boton variante="secundario" className="mt-3" onClick={() => void consulta.refetch()}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
