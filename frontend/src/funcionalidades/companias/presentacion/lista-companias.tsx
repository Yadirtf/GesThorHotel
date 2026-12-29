import { textoNit } from '@/compartido/ui/texto-nit';
import type { ReactNode } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { Compania, CompaniasEncontradas } from '../dominio/companias';
import { textoContacto, textoCredito } from './textos-companias';

export function ListaCompanias({
  encontradas: { companias, hayMas, hayArchivadas },
  texto,
  archivadas,
  buscando,
  enlaceNueva,
  enlaceCompania,
  deudaDe,
}: {
  readonly encontradas: CompaniasEncontradas;
  readonly texto: string;
  readonly archivadas: boolean;
  /** Lo que se ve es de la búsqueda anterior. */
  readonly buscando: boolean;
  readonly enlaceNueva: ReactNode;
  readonly enlaceCompania: (compania: Compania) => ReactNode;
  readonly deudaDe: (compania: Compania) => ReactNode;
}) {
  if (companias.length === 0 && !buscando) {
    return <SinResultados {...{ texto, archivadas, hayArchivadas, enlaceNueva }} />;
  }
  const cuantas = `${hayMas ? 'más de ' : ''}${companias.length}`;
  return (
    <section aria-label="Empresas y agencias" aria-busy={buscando} className="space-y-3">
      <p role="status" className={texto ? 'text-texto-suave' : 'sr-only'}>
        {buscando
          ? 'Buscando…'
          : companias.length === 1
            ? '1 empresa'
            : `${cuantas.charAt(0).toUpperCase()}${cuantas.slice(1)} empresas`}
      </p>
      <ListaFichas etiqueta={archivadas ? 'Empresas archivadas' : 'Empresas'}>
        {companias.map((c) => (
          <Ficha
            key={c.companiaId}
            titulo={c.razonSocial}
            atenuada={c.archivada}
            detalles={[
              <span key="nit" className="tabular-nums">
                {textoNit(c.nit)}
              </span>,
              textoCredito(c.credito),
              textoContacto(c),
              deudaDe(c),
            ].filter(Boolean)}
            accion={enlaceCompania(c)}
          />
        ))}
      </ListaFichas>
      {hayMas ? (
        <p className="text-texto-suave">Hay más. Busca por el nombre o el NIT para encontrarlas.</p>
      ) : null}
    </section>
  );
}

function SinResultados({
  texto,
  archivadas,
  hayArchivadas,
  enlaceNueva,
}: {
  readonly texto: string;
  readonly archivadas: boolean;
  readonly hayArchivadas: boolean;
  readonly enlaceNueva: ReactNode;
}) {
  if (texto) {
    return (
      <EstadoVacio
        icono="buscar"
        titulo={`Ninguna empresa ${archivadas ? 'archivada ' : ''}coincide`}
        descripcion={`Revisa cómo está escrito, o busca por una parte del nombre o el comienzo del NIT.${hayArchivadas && !archivadas ? ' También puede estar en Archivadas.' : ''}`}
      />
    );
  }
  if (archivadas) {
    return (
      <EstadoVacio
        icono="maletin"
        titulo="No hay empresas archivadas"
        descripcion="Las que archives quedan aquí, con sus datos."
      />
    );
  }
  return (
    <EstadoVacio
      icono="maletin"
      titulo={hayArchivadas ? 'Aún no hay empresas activas' : 'Aún no hay empresas'}
      descripcion="Registra las que te envían huéspedes: tendrás a mano su NIT, a quién cobrarle y cuánto plazo le das."
      accion={enlaceNueva}
    />
  );
}
