import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { estaLista, type MisTareas } from '../dominio/reparto';
import { FalloAlCargar } from './fallo-al-cargar';
import { ListaMisTareas } from './mis-tareas';
import { comoSeLeyo } from './como-se-leyo';
import { useDestinoTareas, useMisTareas } from './use-mis-tareas';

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
  const enVivo = useMisTareas(sede.sedeId, miembroId);
  const destino = useDestinoTareas(sede.sedeId, miembroId);
  const { lectura, cargando, refrescar } = enVivo;
  const datos = lectura?.datos;
  return (
    <>
      <EncabezadoPagina
        antetitulo={`${sede.nombre} · Hoy`}
        titulo={datos ? textoFaltan(datos) : 'Tus habitaciones'}
        descripcion={
          datos ? (
            <EstadoLectura {...enVivo} {...comoSeLeyo(lectura)} />
          ) : (
            'Las que te toca limpiar hoy.'
          )
        }
      />
      {!lectura ? (
        <CargandoFichas etiqueta="Cargando tus habitaciones" />
      ) : !datos ? (
        <FalloAlCargar
          que="tus habitaciones"
          sinConexion={lectura.error?.tipo === 'sin-conexion'}
          cargando={cargando}
          alReintentar={() => void refrescar()}
        />
      ) : (
        <ListaMisTareas
          datos={datos}
          destino={destino}
          refrescar={refrescar}
          alPendiente={alPendiente}
        />
      )}
    </>
  );
}
