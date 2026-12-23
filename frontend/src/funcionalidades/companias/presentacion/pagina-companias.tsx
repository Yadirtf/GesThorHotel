import type { ReactNode } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { FiltroFichas } from '@/compartido/ui/filtro-fichas';
import { useTextoQuieto } from '@/compartido/ui/use-texto-quieto';

import type { Compania } from '../dominio/companias';
import { CargaFallida } from './aviso-error-companias';
import { Hecho, type HechoCompania } from './hecho-compania';
import { ListaCompanias } from './lista-companias';
import { useBuscarCompanias, useVistaCompanias } from './use-companias';

/** Con menos, se encuentran de un vistazo y el buscador estorba. */
const DESDE_CUANTAS_SE_BUSCA = 9;
const ESPERA_MS = 350;

export function PaginaCompanias({
  enlaceNueva,
  enlaceCompania,
  hecho,
}: {
  readonly enlaceNueva: ReactNode;
  readonly enlaceCompania: (compania: Compania) => ReactNode;
  readonly hecho: HechoCompania | undefined;
}) {
  const { texto, archivadas, ver } = useVistaCompanias();
  const { quieto } = useTextoQuieto(texto.trim(), ESPERA_MS);
  const todas = useBuscarCompanias({ texto: '', archivadas }).data;
  const { data, isPending, isPlaceholderData, refetch } = useBuscarCompanias({
    texto: quieto,
    archivadas,
  });
  const hayMuchas =
    todas?.ok === true &&
    (todas.valor.hayMas || todas.valor.companias.length >= DESDE_CUANTAS_SE_BUSCA);
  const vacia =
    data?.ok === true && !archivadas && quieto === '' && data.valor.companias.length === 0;
  return (
    <>
      <EncabezadoPagina
        titulo="Empresas y agencias"
        descripcion="A quién le facturas y cuánto plazo le das. Son las mismas en todas tus sedes."
        acciones={data?.ok && !vacia ? enlaceNueva : undefined}
      />
      {archivadas || (data?.ok && data.valor.hayArchivadas) ? (
        <Filtro
          archivadas={archivadas}
          alElegir={(cuales) => {
            ver({ texto: '', archivadas: cuales });
          }}
        />
      ) : null}
      {hayMuchas || texto !== '' ? (
        <Buscador
          texto={texto}
          alEscribir={(nuevo) => {
            ver({ texto: nuevo, archivadas });
          }}
        />
      ) : null}
      {isPending || !data ? (
        <CargandoFichas etiqueta="Cargando las empresas" />
      ) : data.ok ? (
        <ListaCompanias
          encontradas={data.valor}
          buscando={isPlaceholderData}
          {...{ texto: quieto, archivadas, enlaceNueva, enlaceCompania }}
        />
      ) : (
        <CargaFallida error={data.error} reintentar={() => void refetch()} />
      )}
      <Hecho hecho={hecho} />
    </>
  );
}

function Filtro({
  archivadas,
  alElegir,
}: {
  readonly archivadas: boolean;
  readonly alElegir: (archivadas: boolean) => void;
}) {
  return (
    <FiltroFichas
      etiqueta="Cuáles ver"
      opciones={[
        { valor: 'activas', texto: 'Activas' },
        { valor: 'archivadas', texto: 'Archivadas' },
      ]}
      elegida={archivadas ? 'archivadas' : 'activas'}
      alElegir={(valor) => {
        alElegir(valor === 'archivadas');
      }}
    />
  );
}

function Buscador({
  texto,
  alEscribir,
}: {
  readonly texto: string;
  readonly alEscribir: (texto: string) => void;
}) {
  return (
    <Campo
      etiqueta="Buscar por nombre o NIT"
      type="search"
      autoComplete="off"
      enterKeyHint="search"
      maxLength={200}
      className="sm:max-w-md"
      value={texto}
      onChange={(e) => {
        alEscribir(e.target.value);
      }}
    />
  );
}
