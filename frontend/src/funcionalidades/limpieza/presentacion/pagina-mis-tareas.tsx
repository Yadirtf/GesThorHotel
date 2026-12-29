import type { ComponentProps } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import type { AccesoListo } from '@/funcionalidades/acceso';

import type { Quien } from '../dominio/marcas';
import { estaLista, type MisTareas } from '../dominio/reparto';
import { FalloAlCargar } from './fallo-al-cargar';
import { ListaMisTareas } from './mis-tareas';
import { comoSeLeyo } from './como-se-leyo';
import { EstadoEnvio } from './estado-envio';
import { useMarcar } from './use-marcar';
import { useMisTareas } from './use-mis-tareas';

function textoFaltan({ tareas }: MisTareas): string {
  const deHoy = tareas.filter((t) => t.estado !== 'fuera-de-servicio');
  const faltan = deHoy.filter((t) => !estaLista(t)).length;
  if (deHoy.length === 0) return 'Tus habitaciones';
  if (faltan === 0) return deHoy.length === 1 ? 'Ya está lista' : `Listas las ${deHoy.length}`;
  return `Te ${faltan === 1 ? 'falta' : 'faltan'} ${faltan} de ${deHoy.length}`;
}

/** Lo que le toca hoy a quien limpia (#89): nada más, ni las habitaciones de otras personas. */
export function PaginaMisTareas({
  sede,
  miembroId,
  alPendiente,
}: {
  readonly sede: AccesoListo['sede'];
  readonly miembroId: string;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const quien = { sedeId: sede.sedeId, miembroId };
  const enVivo = useMisTareas(quien.sedeId, miembroId);
  const { lectura, cargando, refrescar } = enVivo;
  const antetitulo = `${sede.nombre} · Hoy`;
  if (lectura?.datos) {
    return (
      <ConLista
        antetitulo={antetitulo}
        quien={quien}
        datos={lectura.datos}
        lectura={{ ...enVivo, ...comoSeLeyo(lectura) }}
        alPendiente={alPendiente}
      />
    );
  }
  return (
    <>
      <EncabezadoPagina
        antetitulo={antetitulo}
        titulo="Tus habitaciones"
        descripcion="Las que te toca limpiar hoy."
      />
      {lectura ? (
        <FalloAlCargar
          que="tus habitaciones"
          sinConexion={lectura.error?.tipo === 'sin-conexion'}
          cargando={cargando}
          alReintentar={() => void refrescar()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando tus habitaciones" />
      )}
    </>
  );
}

function ConLista({
  antetitulo,
  quien,
  datos,
  lectura,
  alPendiente,
}: {
  readonly antetitulo: string;
  readonly quien: Quien;
  readonly datos: MisTareas;
  readonly lectura: ComponentProps<typeof EstadoEnvio>['lectura'];
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const marcado = useMarcar(quien, datos, lectura.refrescar);
  return (
    <>
      <EncabezadoPagina
        antetitulo={antetitulo}
        titulo={textoFaltan(marcado.lista)}
        descripcion={
          <EstadoEnvio
            cola={marcado}
            porLimpiar={marcado.lista.tareas.some((t) => t.estado === 'sucia')}
            lectura={lectura}
          />
        }
      />
      <ListaMisTareas
        datos={lectura.fallo === null ? datos : null}
        marcado={marcado}
        alPendiente={alPendiente}
      />
    </>
  );
}
