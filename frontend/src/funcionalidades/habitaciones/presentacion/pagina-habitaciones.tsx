import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { AvisoImportacion } from './importar/aviso-importacion';
import { useImportacion } from './importar/use-importacion';
import { ConInventario } from './con-inventario';
import { InventarioSede, type PropiedadesInventarioSede } from './inventario-sede';

export interface PropiedadesPaginaHabitaciones extends Omit<
  PropiedadesInventarioSede,
  'inventario' | 'enCamino'
> {
  /** Lo que se acaba de hacer en otra pantalla (p. ej. «Guardaste el tipo Matrimonial»). */
  readonly hecho?: string | undefined;
  /** Al resultado de una lista subida desde Excel. */
  readonly enlaceImportacion: (importacionId: string, texto: string) => ReactNode;
}

/** Las habitaciones de la sede, piso por piso, como se ven al recorrer el hotel. */
export function PaginaHabitaciones(propiedades: PropiedadesPaginaHabitaciones) {
  const { sede, hecho } = propiedades;
  const importacion = useImportacion(sede.sedeId, null).data?.importacion ?? null;
  return (
    <ConInventario sedeId={sede.sedeId} titulo="Habitaciones">
      {(inventario) => (
        <>
          {hecho ? (
            <ZonaEnfocada>
              <Aviso tono="exito" titulo={hecho} />
            </ZonaEnfocada>
          ) : null}
          <AvisoImportacion
            key={sede.sedeId}
            importacion={importacion}
            enlaceVer={propiedades.enlaceImportacion}
          />
          {inventario.tipos.length === 0 ? (
            <SinNada {...propiedades} />
          ) : (
            <InventarioSede
              {...propiedades}
              inventario={inventario}
              enCamino={importacion?.estado === 'pendiente'}
            />
          )}
        </>
      )}
    </ConInventario>
  );
}

function SinNada({ sede, enlaceAgregar, enlaceImportar }: PropiedadesPaginaHabitaciones) {
  return (
    <EstadoVacio
      nivel={1}
      icono="cama"
      titulo={`Aún no hay habitaciones en ${sede.nombre}`}
      descripcion="Primero dinos cómo es un tipo de habitación, por ejemplo Matrimonial. Después agregas todas las de ese tipo de una vez, piso por piso."
      accion={
        <>
          {enlaceAgregar('Crear mis habitaciones')}
          {enlaceImportar}
        </>
      }
    />
  );
}
