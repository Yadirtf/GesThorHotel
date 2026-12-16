import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

import { AvisoErrorSedes } from './aviso-error-sedes';
import { FormularioEditarSede } from './formulario-editar-sede';
import { TarjetaEstadoSede } from './tarjeta-estado-sede';
import { useSedes } from './use-sedes';

export interface PropiedadesPaginaSede {
  readonly sedeId: string;
  /** La sede en la que trabaja quien mira. */
  readonly sedeActiva: string;
  /** «Tus sedes», arriba del título (lo pone la ruta). */
  readonly enlaceSedes: ReactNode;
  /** Tras desactivar o reactivar: la ruta vuelve a la lista con este mensaje. */
  readonly alCambiarEstado: (mensaje: string) => void;
}

/** La ficha de una sede: sus datos y su estado. Sale de la misma lista de sedes. */
export function PaginaSede({
  sedeId,
  sedeActiva,
  enlaceSedes,
  alCambiarEstado,
}: PropiedadesPaginaSede) {
  const consulta = useSedes();
  const datos = consulta.data;
  if (!datos) return <CargandoFichas etiqueta="Cargando la sede" cantidad={2} alto="h-48" />;
  if (!datos.ok) {
    return (
      <>
        {enlaceSedes}
        <AvisoErrorSedes error={datos.error} reintentar={() => void consulta.refetch()} />
      </>
    );
  }
  const sede = datos.valor.find((s) => s.sedeId === sedeId);
  if (!sede) {
    return (
      <EstadoVacio
        nivel={1}
        icono="sede"
        titulo="Esa sede no existe en tu hotel"
        descripcion="Vuelve a la lista de tus sedes."
        accion={enlaceSedes}
      />
    );
  }
  const activas = datos.valor.filter((s) => s.estado === 'activa').length;
  return (
    <>
      {enlaceSedes}
      <EncabezadoPagina
        titulo={sede.nombre}
        descripcion={
          <span className="flex flex-wrap items-center gap-2">
            {sede.municipio?.nombre}
            {sede.estado === 'inactiva' ? (
              <InsigniaEstado tono="neutro">Inactiva</InsigniaEstado>
            ) : null}
          </span>
        }
      />
      <FormularioEditarSede key={`${sede.sedeId}-${sede.estado}`} sede={sede} />
      <TarjetaEstadoSede
        sede={sede}
        unicaActiva={activas <= 1}
        esLaTuya={sede.sedeId === sedeActiva}
        alTerminar={alCambiarEstado}
      />
    </>
  );
}
