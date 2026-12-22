import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { useMiembros } from '@/funcionalidades/equipo';

import { aConsulta, errorDeFechas, type Filtros, hayFiltros } from '../dominio/filtros';
import { FiltrosActividad } from './filtros-actividad';
import type { EnlaceFicha } from './fila-actividad';
import { ResultadosActividad } from './resultados-actividad';
import { useHoy } from './use-hoy';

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
  const hoy = useHoy();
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
          alVerMes={() => {
            alFiltrar({ periodo: 'mes' });
          }}
          hoy={hoy}
          variasSedes={acceso.acceso.sedes.length > 1}
          enlaceFicha={enlaceFicha}
        />
      ) : (
        // En el computador el error ya está bajo la fecha; en el celular los campos están en la hoja.
        <Aviso tono="info" titulo="Revisa las fechas" className="sm:hidden">
          {errorDeFechas(filtros)}
        </Aviso>
      )}
    </>
  );
}
