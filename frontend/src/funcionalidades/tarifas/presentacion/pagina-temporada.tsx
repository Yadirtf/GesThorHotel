import { type ReactNode, useState } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import { ConTarifas, type TarifasListas } from './con-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { EliminarTemporada } from './eliminar-temporada';
import { FormularioTemporada } from './formulario-temporada';
import { escribirPrecios } from './escribir-precios';

export interface PropiedadesPaginaTemporada {
  readonly sedeId: string;
  readonly temporadaId: string;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (hecho: string) => void;
}

export function PaginaTemporada(propiedades: PropiedadesPaginaTemporada) {
  return (
    <ConTarifas
      sedeId={propiedades.sedeId}
      titulo="Temporada"
      enlaceVolver={propiedades.enlaceVolver}
      alDia
    >
      {(listas) => <Contenido {...propiedades} {...listas} />}
    </ConTarifas>
  );
}

function Contenido({
  sedeId,
  temporadaId,
  enlaceVolver,
  alPendiente,
  alTerminar,
  tarifas,
  tipos,
}: PropiedadesPaginaTemporada & TarifasListas) {
  const casos = useCasosTarifas();
  // La temporada con la que se abrió: al eliminarla, la pantalla no dice «no existe» justo antes de volver.
  const [previa] = useState(() => tarifas.temporadas.find((t) => t.temporadaId === temporadaId));
  if (!previa) {
    return (
      <EstadoVacio
        nivel={1}
        icono="calendario"
        titulo="Esa temporada no existe en esta sede"
        descripcion="Vuelve a las tarifas para ver las que hay."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina antetitulo="Temporada" titulo={previa.nombre} />
      <FormularioTemporada
        sedeId={sedeId}
        tarifas={tarifas}
        previa={previa}
        tipos={tipos}
        inicial={() => ({
          nombre: previa.nombre,
          desde: previa.desde,
          hasta: previa.hasta,
          estanciaMinima: String(previa.estanciaMinima ?? ''),
          precios: escribirPrecios(tipos, previa.precios, tarifas.base),
        })}
        textoBoton="Guardar cambios"
        guardar={(escrita) => casos.editarTemporada(previa, escrita, tarifas)}
        alGuardar={(t) => {
          alTerminar(`Guardaste la temporada ${t.nombre}`);
        }}
        alPendiente={alPendiente}
      />
      <EliminarTemporada sedeId={sedeId} temporada={previa} alTerminar={alTerminar} />
    </>
  );
}
