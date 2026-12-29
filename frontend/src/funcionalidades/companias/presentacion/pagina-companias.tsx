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
import { type Cuales, useBuscarCompanias, useVistaCompanias } from './use-companias';

/** Con menos, se encuentran de un vistazo y el buscador estorba. */
const DESDE_CUANTAS_SE_BUSCA = 9;
const ESPERA_MS = 350;

interface PropiedadesPaginaCompanias {
  readonly enlaceNueva: ReactNode;
  readonly enlaceCompania: (compania: Compania) => ReactNode;
  /** «Debe $ 1.250.000», si alguna vez quedó debiendo. */
  readonly deudaDe: (compania: Compania) => ReactNode;
  /** Las que deben, de la que más a la que menos. null: quien mira no puede verlo. */
  readonly teDeben: ReactNode;
  /** No se pudo saber cuánto deben: se dice, para que nadie lea «no debe». */
  readonly avisoDeudas: ReactNode;
  readonly hecho: HechoCompania | undefined;
}

function useLista(conDeudas: boolean) {
  const { texto, cuales: elegidas, ver } = useVistaCompanias();
  const cuales = conDeudas ? elegidas : elegidas === 'te-deben' ? 'activas' : elegidas;
  const archivadas = cuales === 'archivadas';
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
  return {
    ...{ texto, cuales, archivadas, ver, quieto, hayMuchas, vacia, data },
    hayArchivadas: archivadas || (data?.ok === true && data.valor.hayArchivadas),
    cargando: isPending,
    buscando: isPlaceholderData,
    reintentar: () => void refetch(),
  };
}

export function PaginaCompanias({
  enlaceNueva,
  enlaceCompania,
  deudaDe,
  teDeben,
  avisoDeudas,
  hecho,
}: PropiedadesPaginaCompanias) {
  const lista = useLista(Boolean(teDeben));
  const { texto, cuales, archivadas, ver, quieto, data, hayMuchas, vacia, hayArchivadas } = lista;
  return (
    <>
      <EncabezadoPagina
        titulo="Empresas y agencias"
        descripcion="A quién le facturas y cuánto plazo le das. Son las mismas en todas tus sedes."
        acciones={data?.ok && !vacia ? enlaceNueva : undefined}
      />
      {cuales !== 'activas' || (data?.ok && !vacia && (teDeben || hayArchivadas)) ? (
        <Filtro
          {...{ cuales, hayArchivadas }}
          conDeudas={Boolean(teDeben)}
          alElegir={(nuevas) => {
            ver({ texto: '', cuales: nuevas });
          }}
        />
      ) : null}
      {cuales === 'te-deben' ? (
        teDeben
      ) : (
        <>
          {hayMuchas || texto !== '' ? (
            <Buscador
              texto={texto}
              alEscribir={(nuevo) => {
                ver({ texto: nuevo, cuales });
              }}
            />
          ) : null}
          {avisoDeudas}
          {lista.cargando || !data ? (
            <CargandoFichas etiqueta="Cargando las empresas" />
          ) : data.ok ? (
            <ListaCompanias
              encontradas={data.valor}
              buscando={lista.buscando}
              {...{ texto: quieto, archivadas, enlaceNueva, enlaceCompania, deudaDe }}
            />
          ) : (
            <CargaFallida error={data.error} reintentar={lista.reintentar} />
          )}
        </>
      )}
      <Hecho hecho={hecho} />
    </>
  );
}

const TEXTO_CUALES: Readonly<Record<Cuales, string>> = {
  activas: 'Activas',
  'te-deben': 'Te deben',
  archivadas: 'Archivadas',
};
function Filtro({
  cuales,
  conDeudas,
  hayArchivadas,
  alElegir,
}: {
  readonly cuales: Cuales;
  readonly conDeudas: boolean;
  readonly hayArchivadas: boolean;
  readonly alElegir: (cuales: Cuales) => void;
}) {
  const opciones = (['activas', 'te-deben', 'archivadas'] as const).filter(
    (valor) =>
      valor === cuales || valor === 'activas' || (valor === 'te-deben' ? conDeudas : hayArchivadas),
  );
  return (
    <FiltroFichas
      etiqueta="Cuáles ver"
      opciones={opciones.map((valor) => ({ valor, texto: TEXTO_CUALES[valor] }))}
      elegida={cuales}
      alElegir={(valor) => {
        alElegir(opciones.find((o) => o === valor) ?? 'activas');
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
