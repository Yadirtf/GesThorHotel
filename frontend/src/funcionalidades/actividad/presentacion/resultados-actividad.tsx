import { useEffect, useRef, useState } from 'react';

import type { Fecha } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { Consulta } from '../dominio/actividad';
import type { EnlaceFicha } from './fila-actividad';
import { ListaActividad } from './lista-actividad';
import { FalloActividad, useActividad } from './use-actividad';

/** Lo que trae una consulta. Con otros filtros vuelve a empezar (la página le pone otra `key`). */
export function ResultadosActividad({
  consulta,
  filtrada,
  alVerMes,
  ...lista
}: {
  readonly consulta: Consulta;
  readonly filtrada: boolean;
  readonly alVerMes: () => void;
  readonly hoy: Fecha;
  readonly variasSedes: boolean;
  readonly enlaceFicha: EnlaceFicha;
}) {
  const actividad = useActividad(consulta);
  const [vistos, setVistos] = useState(0);
  const primeroNuevo = useRef<HTMLLIElement>(null);
  const movimientos = actividad.data?.pages.flatMap((p) => p.movimientos) ?? [];
  const nuevos = vistos > 0 ? movimientos.length - vistos : 0;
  useEffect(() => {
    if (nuevos > 0) primeroNuevo.current?.focus();
  }, [nuevos]);

  if (!actividad.data) {
    return actividad.isError ? (
      <CargaFallida
        error={actividad.error}
        cargando={actividad.isFetching}
        alReintentar={() => void actividad.refetch()}
      />
    ) : (
      <CargandoFichas etiqueta="Cargando la actividad" />
    );
  }
  if (movimientos.length === 0) return <SinActividad filtrada={filtrada} alVerMes={alVerMes} />;
  return (
    <>
      <ListaActividad
        {...lista}
        movimientos={movimientos}
        primeroNuevo={{ id: movimientos[vistos]?.id ?? null, ref: primeroNuevo }}
      />
      <p role="status" className="sr-only">
        {nuevos > 0 ? `Agregamos ${nuevos} más a la lista` : ''}
      </p>
      <VerMas
        actividad={actividad}
        alPedir={() => {
          setVistos(movimientos.length);
        }}
      />
    </>
  );
}

function VerMas({
  actividad,
  alPedir,
}: {
  readonly actividad: ReturnType<typeof useActividad>;
  readonly alPedir: () => void;
}) {
  return (
    <>
      {actividad.hasNextPage ? (
        <Boton
          variante="secundario"
          className="w-full sm:w-auto"
          cargando={actividad.isFetchingNextPage}
          onClick={() => {
            alPedir();
            void actividad.fetchNextPage();
          }}
        >
          {actividad.isFetchingNextPage
            ? 'Cargando…'
            : actividad.isFetchNextPageError
              ? 'Reintentar'
              : 'Ver más'}
        </Boton>
      ) : (
        <p className="text-center text-texto-suave">No hay más actividad en estas fechas.</p>
      )}
      {actividad.isFetchNextPageError ? (
        <Aviso tono="peligro" titulo="No pudimos traer más">
          Lo que ya ves sigue aquí.
        </Aviso>
      ) : null}
    </>
  );
}

function SinActividad({
  filtrada,
  alVerMes,
}: {
  readonly filtrada: boolean;
  readonly alVerMes: () => void;
}) {
  return filtrada ? (
    <EstadoVacio
      icono="buscar"
      titulo="Nada con estos filtros"
      descripcion="Prueba con más días o quita los filtros."
    />
  ) : (
    <EstadoVacio
      icono="reloj"
      titulo="No hay actividad en los últimos 7 días"
      descripcion="Cuando tú o tu equipo cambien algo, lo verás aquí."
      accion={
        <Boton variante="secundario" onClick={alVerMes}>
          Ver últimos 30 días
        </Boton>
      }
    />
  );
}

function CargaFallida({
  error,
  cargando,
  alReintentar,
}: {
  readonly error: Error;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  const tipo = error instanceof FalloActividad ? error.causa.tipo : 'inesperado';
  if (tipo === 'sin-permiso') {
    return (
      <Aviso tono="info" titulo="Esta sección es del dueño del hotel">
        Si ya lo eres, sal y vuelve a entrar.
      </Aviso>
    );
  }
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar la actividad">
      <p>
        {tipo === 'sin-conexion'
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
