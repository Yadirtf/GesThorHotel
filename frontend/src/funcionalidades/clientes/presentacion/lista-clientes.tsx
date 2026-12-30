import { type ReactNode, useEffect, useRef, useState } from 'react';

import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { Cliente } from '../dominio/cliente';
import { hoyEnColombia } from '../dominio/cortesia';
import { CargaFallida } from './carga-fallida';
import { mensajeDe, textoModulos, textoPlan, textoSedes } from './textos-clientes';
import { aLaVista, causaDe, useListaClientes } from './use-clientes';

export function ListaClientes({
  enlaceFicha,
}: {
  readonly enlaceFicha: (cliente: Cliente) => ReactNode;
}) {
  const lista = useListaClientes();
  const [vistos, setVistos] = useState(0);
  const contenedor = useRef<HTMLDivElement>(null);
  const { datos, causa } = aLaVista(lista);
  const reintentar = () => void lista.refetch();
  const clientes = datos?.pages.flatMap((p) => p.clientes) ?? [];
  const nuevos = vistos > 0 ? clientes.length - vistos : 0;
  useEffect(() => {
    if (nuevos <= 0) return;
    contenedor.current?.querySelectorAll('li')[vistos]?.querySelector('a')?.focus();
  }, [nuevos, vistos]);

  if (!datos) {
    return causa ? (
      <CargaFallida error={causa} cargando={lista.isFetching} alReintentar={reintentar} />
    ) : (
      <CargandoFichas etiqueta="Cargando los clientes" alto="h-52" />
    );
  }
  if (clientes.length === 0) {
    return (
      <EstadoVacio
        icono="sede"
        titulo="Todavía no hay clientes"
        descripcion="Cuando un hotel cree su cuenta, aparecerá aquí. No tienes que agregarlo tú."
      />
    );
  }
  return (
    <div ref={contenedor} className="space-y-6">
      {causa && lista.isRefetchError ? (
        <CargaFallida
          conLoDeAntes
          error={causa}
          cargando={lista.isRefetching}
          alReintentar={reintentar}
        />
      ) : null}
      <ListaFichas etiqueta="Clientes">
        {clientes.map((cliente) => (
          <FichaDeLista key={cliente.hotelId} cliente={cliente} accion={enlaceFicha(cliente)} />
        ))}
      </ListaFichas>
      <p role="status" className="sr-only">
        {nuevos > 0 ? `Agregamos ${nuevos} más a la lista` : ''}
      </p>
      <VerMas
        lista={lista}
        alPedir={() => {
          setVistos(clientes.length);
        }}
      />
    </div>
  );
}

function FichaDeLista({
  cliente,
  accion,
}: {
  readonly cliente: Cliente;
  readonly accion: ReactNode;
}) {
  const hoy = hoyEnColombia();
  return (
    <Ficha
      titulo={cliente.razonSocial}
      insignias={
        cliente.plan?.estado === 'vencido' ? (
          <InsigniaEstado tono="advertencia">Plan vencido</InsigniaEstado>
        ) : undefined
      }
      detalles={[
        textoPlan(cliente.plan, hoy),
        textoSedes(cliente.sedes),
        ...(cliente.modulos.length > 0 ? [textoModulos(cliente)] : []),
        `Cliente desde el ${textoDia(cliente.desde, hoy)}`,
      ]}
      accion={accion}
    />
  );
}

function VerMas({
  lista,
  alPedir,
}: {
  readonly lista: ReturnType<typeof useListaClientes>;
  readonly alPedir: () => void;
}) {
  if (!lista.hasNextPage) return null;
  const { isFetchingNextPage: cargando, isFetchNextPageError: fallo } = lista;
  return (
    <>
      {fallo ? (
        <Aviso tono="peligro" titulo="No pudimos traer más">
          {mensajeDe(causaDe(lista.error)).detalle} Lo que ya ves sigue aquí.
        </Aviso>
      ) : null}
      <Boton
        variante="secundario"
        className="w-full sm:w-auto"
        cargando={cargando}
        onClick={() => {
          alPedir();
          void lista.fetchNextPage();
        }}
      >
        {cargando ? 'Cargando…' : fallo ? 'Reintentar' : 'Ver más'}
      </Boton>
    </>
  );
}
