import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import type { Filtros } from '../dominio/tablero';
import type { Buscada } from './use-ir-a-la-buscada';
import { TableroLimpieza } from './tablero-limpieza';
import { type Lectura, useTablero } from './use-tablero';

export interface PropiedadesPaginaLimpieza {
  readonly sede: AccesoListo['sede'];
  readonly filtros: Filtros;
  readonly alFiltrar: (filtros: Filtros) => void;
  readonly alPendiente: (pendiente: boolean) => void;
  /** La que se eligió en el buscador; `vez` cambia aunque se elija la misma. */
  readonly buscada: Buscada | null;
  readonly enlaceInicio: ReactNode;
  readonly enlaceAgregar: ReactNode;
}

const SinPermiso = ({ enlaceInicio }: Pick<PropiedadesPaginaLimpieza, 'enlaceInicio'>) => (
  <EstadoVacio
    nivel={1}
    icono="escoba"
    titulo="La limpieza la lleva el ama de llaves"
    descripcion="Si necesitas verla, pídele acceso a quien administra tu hotel."
    accion={enlaceInicio}
  />
);

/** Cómo está cada habitación hoy, en vivo: qué falta limpiar, qué está listo y qué no se puede usar (#81). */
export function PaginaLimpieza(propiedades: PropiedadesPaginaLimpieza) {
  return propiedades.sede.permisos.includes('estados.gestionar') ? (
    <ConTablero {...propiedades} />
  ) : (
    <SinPermiso {...propiedades} />
  );
}

const comoSeLeyo = ({ leidoEn, error }: Lectura) => ({
  leidoEn,
  fallo: error && (error.tipo === 'sin-conexion' ? ('sin-conexion' as const) : ('otro' as const)),
});

function ConTablero(propiedades: PropiedadesPaginaLimpieza) {
  const { sede, enlaceAgregar } = propiedades;
  const enVivo = useTablero(sede.sedeId);
  const { lectura, cargando, refrescar } = enVivo;
  if (lectura?.error?.tipo === 'sin-permiso') return <SinPermiso {...propiedades} />;
  const tablero = lectura?.tablero;
  const puedeAgregar = sede.permisos.includes('habitaciones.gestionar');
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Limpieza"
        descripcion={
          tablero ? (
            <EstadoLectura {...enVivo} {...comoSeLeyo(lectura)} />
          ) : (
            'Cómo está cada habitación hoy.'
          )
        }
      />
      {!lectura ? (
        <CargandoFichas etiqueta="Cargando las habitaciones" />
      ) : !tablero ? (
        <Aviso tono="peligro" titulo="No pudimos cargar las habitaciones">
          <p>
            {lectura.error?.tipo === 'sin-conexion'
              ? 'Revisa tu internet y vuelve a intentarlo.'
              : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
          </p>
          <Boton
            variante="secundario"
            className="mt-3"
            cargando={cargando}
            onClick={() => void refrescar()}
          >
            Reintentar
          </Boton>
        </Aviso>
      ) : tablero.habitaciones.length === 0 ? (
        <EstadoVacio
          icono="cama"
          titulo={`Aún no hay habitaciones en ${sede.nombre}`}
          descripcion={
            puedeAgregar
              ? 'Cuando las agregues, aquí verás cuáles están sucias y cuáles listas.'
              : 'Las agrega el administrador. Cuando estén, las verás aquí.'
          }
          accion={puedeAgregar ? enlaceAgregar : undefined}
        />
      ) : (
        <TableroLimpieza {...propiedades} tablero={tablero} refrescar={refrescar} />
      )}
    </>
  );
}
