import { type ReactNode, useState } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { useMiembros } from '@/funcionalidades/equipo';

import { aConsulta, type Filtros, hayFiltros } from '../dominio/filtros';
import { hoyEnColombia } from '../dominio/por-dia';
import { FiltrosActividad } from './filtros-actividad';
import type { EnlaceFicha } from './lista-actividad';
import { ResultadosActividad } from './resultados-actividad';

export interface PropiedadesPaginaActividad {
  readonly acceso: AccesoListo;
  readonly filtros: Filtros;
  readonly alFiltrar: (filtros: Filtros) => void;
  readonly enlaceFicha: EnlaceFicha;
  readonly enlaceInicio: ReactNode;
}

/** Quién hizo qué en el hotel (#67). Es del dueño: también muestra lo que hacen los administradores. */
export function PaginaActividad({ enlaceInicio, ...resto }: PropiedadesPaginaActividad) {
  if (!resto.acceso.sede.permisos.includes('auditoria.ver')) {
    return (
      <EstadoVacio
        nivel={1}
        icono="reloj"
        titulo="Esta sección es del dueño del hotel"
        descripcion="Si necesitas saber quién hizo un cambio, pregúntale."
        accion={enlaceInicio}
      />
    );
  }
  return <Contenido {...resto} />;
}

function Contenido({
  acceso,
  filtros,
  alFiltrar,
  enlaceFicha,
}: Omit<PropiedadesPaginaActividad, 'enlaceInicio'>) {
  const [hoy] = useState(() => hoyEnColombia());
  // Sin el equipo solo falta un filtro: la actividad se ve igual.
  const equipo = useMiembros(acceso.sede.sedeId).data;
  const consulta = aConsulta(filtros, hoy);
  return (
    <>
      <EncabezadoPagina
        titulo="Actividad"
        descripcion="Los cambios de tu hotel, con quién los hizo y cuándo. Este registro no se puede editar ni borrar."
      />
      <FiltrosActividad
        filtros={filtros}
        personas={equipo?.ok ? equipo.valor : []}
        hoy={hoy}
        alCambiar={alFiltrar}
      />
      {consulta ? (
        <ResultadosActividad
          key={JSON.stringify(consulta)}
          consulta={consulta}
          filtrada={hayFiltros(filtros)}
          hoy={hoy}
          variasSedes={acceso.acceso.sedes.length > 1}
          enlaceFicha={enlaceFicha}
        />
      ) : null}
    </>
  );
}
