import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import type { Filtros } from '../dominio/tablero';
import { comoSeLeyo } from './como-se-leyo';
import { FalloAlCargar } from './fallo-al-cargar';
import { PaginaMisTareas } from './pagina-mis-tareas';
import type { Buscada } from './use-ir-a-la-buscada';
import { TableroLimpieza } from './tablero-limpieza';
import { useQuienLimpia } from './use-reparto';
import { useTablero } from './use-tablero';

export interface PropiedadesPaginaLimpieza {
  readonly sede: AccesoListo['sede'];
  readonly miembroId: string;
  /** Correo o usuario con el que entró. */
  readonly cuenta: string;
  readonly compartido: boolean;
  readonly seguia: boolean;
  /** Lo que se acaba de hacer en otra pantalla. */
  readonly hecho?: string | undefined;
  readonly filtros: Filtros;
  readonly alFiltrar: (filtros: Filtros) => void;
  readonly alPendiente: (pendiente: boolean) => void;
  /** La que se eligió en el buscador; `vez` cambia aunque se elija la misma. */
  readonly buscada: Buscada | null;
  readonly enlaceInicio: ReactNode;
  readonly enlaceAgregar: ReactNode;
  readonly enlaceRepartir: (texto: string) => ReactNode;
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
  const { permisos } = propiedades.sede;
  if (permisos.includes('estados.gestionar')) return <ConTablero {...propiedades} />;
  return permisos.includes('limpieza.propias') ? (
    <PaginaMisTareas {...propiedades} />
  ) : (
    <SinPermiso {...propiedades} />
  );
}

function SinHabitaciones({
  sede,
  enlaceAgregar,
}: Pick<PropiedadesPaginaLimpieza, 'sede' | 'enlaceAgregar'>) {
  const puedeAgregar = sede.permisos.includes('habitaciones.gestionar');
  return (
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
  );
}

function ConTablero(propiedades: PropiedadesPaginaLimpieza) {
  const { sede, hecho, enlaceRepartir } = propiedades;
  const enVivo = useTablero(sede.sedeId);
  const { lectura, cargando, refrescar } = enVivo;
  const reparto = useQuienLimpia(sede.sedeId, sede.permisos.includes('limpieza.asignar'));
  if (lectura?.error?.tipo === 'sin-permiso') return <SinPermiso {...propiedades} />;
  const tablero = lectura?.datos;
  return (
    <>
      {hecho ? (
        <ZonaEnfocada>
          <Aviso tono="exito" titulo={hecho} />
        </ZonaEnfocada>
      ) : null}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Limpieza"
        acciones={
          reparto.sePuede
            ? enlaceRepartir(reparto.repartido ? 'Cambiar reparto' : 'Repartir')
            : null
        }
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
        <FalloAlCargar
          que="las habitaciones"
          sinConexion={lectura.error?.tipo === 'sin-conexion'}
          cargando={cargando}
          alReintentar={() => void refrescar()}
        />
      ) : tablero.habitaciones.length === 0 ? (
        <SinHabitaciones {...propiedades} />
      ) : (
        <TableroLimpieza
          {...propiedades}
          tablero={tablero}
          refrescar={refrescar}
          quienLimpia={reparto.quienLimpia}
        />
      )}
    </>
  );
}
