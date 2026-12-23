import { type ReactNode, useId } from 'react';

import type { FilaBusqueda, GrupoBusqueda } from '@/compartido/dominio/grupo-busqueda';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Esqueleto } from '@/compartido/ui/esqueleto';

/** Una fila gris mientras llega la respuesta. */
export function CargandoResultados() {
  return (
    <div aria-busy="true" className="space-y-2">
      <Esqueleto className="h-14 rounded-control" />
      <Esqueleto className="h-14 rounded-control" />
    </div>
  );
}

/** Lo que encontró una funcionalidad, con su propio «Reintentar»: si una falla, las demás siguen sirviendo. */
export function GrupoResultados({
  titulo,
  grupo: { estado, filas, nota, reintentar },
  enlace,
}: {
  readonly titulo: string;
  readonly grupo: GrupoBusqueda;
  readonly enlace: (fila: FilaBusqueda) => ReactNode;
}) {
  const idTitulo = useId();
  if (estado === 'quieto' || (estado === 'listo' && filas.length === 0)) return null;
  return (
    <section aria-labelledby={idTitulo} className="space-y-1">
      <h3 id={idTitulo} className="px-3 text-detalle font-semibold text-texto-suave">
        {titulo}
      </h3>
      {estado === 'cargando' ? (
        <CargandoResultados />
      ) : estado === 'listo' ? (
        <>
          <ul>
            {filas.map((fila) => (
              <li key={fila.id}>{enlace(fila)}</li>
            ))}
          </ul>
          {nota ? <p className="px-3 text-detalle text-texto-suave">{nota}</p> : null}
        </>
      ) : estado === 'muy-seguido' ? (
        <Aviso tono="info" titulo="Buscaste muchas veces seguidas">
          <p>Espera un minuto y vuelve a buscar.</p>
          <Boton variante="secundario" className="mt-2" onClick={reintentar}>
            Buscar de nuevo
          </Boton>
        </Aviso>
      ) : (
        <Aviso
          tono="peligro"
          titulo={`No pudimos buscar ${titulo.charAt(0).toLowerCase()}${titulo.slice(1)}`}
        >
          <Boton variante="secundario" className="mt-2" onClick={reintentar}>
            Reintentar
          </Boton>
        </Aviso>
      )}
    </section>
  );
}
