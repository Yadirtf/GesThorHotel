import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';
import {
  type Calendario,
  type ErrorCalendario,
  SinHabitaciones,
  useCalendario,
} from '@/funcionalidades/calendario';

import { turnoDe } from '../dominio/turno';
import { ListasDelTurno, type PropiedadesListas } from './listas-del-turno';

export interface PropiedadesPaginaLlegadas extends Omit<PropiedadesListas, 'sedeId'> {
  readonly sede: AccesoListo['sede'];
  readonly enlaceAgregar: ReactNode;
  readonly enlaceCalendario: ReactNode;
  /** Para quien llega sin reserva (#103). */
  readonly enlaceRecibir: ReactNode;
}

/** Quién llega y quién sale hoy, y si su habitación está lista (#88). */
export function PaginaLlegadas({ enlaceRecibir, ...propiedades }: PropiedadesPaginaLlegadas) {
  const { sede } = propiedades;
  // Sin fecha: qué día es hoy lo dice la API, y cambia solo aunque la pantalla siga abierta.
  const { lectura, cargando, enPausa, refrescar } = useCalendario(sede.sedeId, undefined, 1);
  const { calendario = null, error = null, leidoEn = 0 } = lectura ?? {};
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Llegadas y salidas"
        acciones={calendario && calendario.habitaciones.length > 0 ? enlaceRecibir : null}
        descripcion={
          calendario ? (
            <EstadoLectura
              {...{ leidoEn, cargando, enPausa, refrescar }}
              fallo={error && (error === 'sin-conexion' ? 'sin-conexion' : 'otro')}
            />
          ) : (
            'Quién llega y quién sale hoy, y qué habitaciones están listas.'
          )
        }
      />
      {lectura ? null : <CargandoFichas etiqueta="Cargando las llegadas y salidas" />}
      {lectura && !calendario ? (
        <NoCargo error={error} cargando={cargando} reintentar={() => void refrescar()} />
      ) : null}
      {calendario ? (
        <DelDia {...propiedades} calendario={calendario} refrescar={() => void refrescar()} />
      ) : null}
    </>
  );
}

function DelDia({
  sede,
  calendario,
  refrescar,
  enlaceAgregar,
  enlaceCalendario,
  ...listas
}: Omit<PropiedadesPaginaLlegadas, 'enlaceRecibir'> & {
  readonly calendario: Calendario;
  readonly refrescar: () => void;
}) {
  if (calendario.habitaciones.length === 0) {
    return <SinHabitaciones {...{ sede, enlaceAgregar }} queVera="quién llega y quién sale" />;
  }
  return (
    <ListasDelTurno
      {...{ ...listas, calendario, refrescar }}
      sedeId={sede.sedeId}
      turno={turnoDe(calendario)}
      siNadie={
        <EstadoVacio
          icono="entrar"
          titulo="Hoy no hay llegadas ni salidas"
          descripcion="Cuando alguien reserve para hoy, aparecerá aquí."
          accion={enlaceCalendario}
        />
      }
    />
  );
}

function NoCargo({
  error,
  cargando,
  reintentar,
}: {
  readonly error: ErrorCalendario | null;
  readonly cargando: boolean;
  readonly reintentar: () => void;
}) {
  const detalle =
    error === 'sin-permiso'
      ? 'Tu rol ya no ve las reservas. Pídele al dueño que lo revise.'
      : error === 'sin-conexion'
        ? 'Revisa tu internet y vuelve a intentarlo.'
        : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.';
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar las llegadas y salidas">
      <p>{detalle}</p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={reintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
