import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { AvisoCarga } from './aviso-carga';
import { CajasAbiertas } from './cajas-abiertas';
import { ListaCierres } from './lista-cierres';
import { type EnlaceCerrar, MiCaja } from './mi-caja';
import { AL_CARGAR } from './textos-errores-caja';
import { causaDe, useMiCajaAlDia } from './use-caja';

export interface PropiedadesPaginaCaja {
  readonly sede: AccesoListo['sede'];
  readonly enlaceCerrar: EnlaceCerrar;
  readonly enlaceInicio: ReactNode;
}

/** La caja de cada turno (#97): abrirla, cerrarla y ver cómo cuadraron las anteriores. */
export function PaginaCaja({ enlaceInicio, ...resto }: PropiedadesPaginaCaja) {
  if (!resto.sede.permisos.includes('folios.gestionar')) {
    const { titulo, detalle } = AL_CARGAR['sin-permiso'];
    return (
      <EstadoVacio
        nivel={1}
        icono="caja"
        titulo={titulo}
        descripcion={detalle}
        accion={enlaceInicio}
      />
    );
  }
  return <Contenido {...resto} />;
}

function Contenido({
  sede: { sedeId, permisos },
  enlaceCerrar,
}: Omit<PropiedadesPaginaCaja, 'enlaceInicio'>) {
  const mia = useMiCajaAlDia(sedeId);
  const causa = causaDe(mia.error);
  const supervisa = permisos.includes('caja.supervisar');
  return (
    <>
      <EncabezadoPagina
        titulo="Caja"
        descripcion="Abre tu caja al empezar el turno y ciérrala al entregar."
      />
      <div className="grid gap-8 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        <div className="space-y-3">
          {mia.data ? (
            <>
              <MiCaja caja={mia.data} ahora={mia.dataUpdatedAt} enlaceCerrar={enlaceCerrar} />
              <EstadoLectura
                leidoEn={mia.dataUpdatedAt}
                fallo={causa && (causa === 'sin-conexion' ? 'sin-conexion' : 'otro')}
                cargando={mia.isFetching}
                enPausa={mia.enPausa}
                refrescar={mia.refrescar}
              />
            </>
          ) : causa ? (
            <AvisoCarga
              causa={causa}
              cargando={mia.isFetching}
              alReintentar={() => void mia.refetch()}
            />
          ) : (
            <CargandoFichas etiqueta="Cargando tu caja…" cantidad={1} alto="h-64" />
          )}
        </div>
        <div className="min-w-0 space-y-8">
          {supervisa ? <CajasAbiertas sedeId={sedeId} enlaceCerrar={enlaceCerrar} /> : null}
          <ListaCierres sedeId={sedeId} supervisa={supervisa} />
        </div>
      </div>
    </>
  );
}
