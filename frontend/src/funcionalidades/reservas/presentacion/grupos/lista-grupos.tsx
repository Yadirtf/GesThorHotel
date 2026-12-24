import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { hoyEnElHotel } from '../../dominio/estadia';
import type { GrupoEnLista } from '../../dominio/grupo';
import { nombreGrupo } from '../../dominio/quien-es';
import { textoFechas } from '../../dominio/textos-reserva';
import { detalleFallo } from '../textos-precio';
import { textoVendidasYApartadas } from '../apartadas/textos-apartadas';
import { useGrupos } from './use-grupos';

const detallesDe = (grupo: GrupoEnLista, hoy: Fecha): readonly string[] => [
  // Sin responsable, el número ya es el título.
  `${grupo.responsable ? `Grupo ${grupo.numero} · ` : ''}${textoVendidasYApartadas(grupo.habitaciones, grupo.apartadas)}`,
  textoFechas(grupo, hoy).replace(/^d/, 'D'),
];

/** Los grupos que no han terminado, primero el que llega antes. */
export function ListaGrupos({
  sedeId,
  enlaceGrupo,
  enlaceNuevo,
}: {
  readonly sedeId: string;
  readonly enlaceGrupo: (grupo: GrupoEnLista) => ReactNode;
  readonly enlaceNuevo: (texto: string) => ReactNode;
}) {
  const [hoy] = useState(hoyEnElHotel);
  const { data, isFetching, refetch } = useGrupos(sedeId);
  if (!data) return <CargandoFichas etiqueta="Cargando los grupos" />;
  if (!data.ok) {
    return (
      <Aviso tono="peligro" titulo="No pudimos cargar los grupos">
        <p>{detalleFallo(data.error)}</p>
        <Boton
          variante="secundario"
          className="mt-3"
          cargando={isFetching}
          onClick={() => void refetch()}
        >
          Reintentar
        </Boton>
      </Aviso>
    );
  }
  const { grupos, hayMas } = data.valor;
  if (grupos.length === 0) {
    return (
      <EstadoVacio
        icono="equipo"
        titulo="No hay grupos por llegar"
        descripcion="Si piden varias habitaciones para las mismas fechas, resérvalas juntas."
        accion={enlaceNuevo('Reservar el primer grupo')}
      />
    );
  }
  return (
    <>
      <ListaFichas etiqueta="Grupos">
        {grupos.map((grupo) => (
          <Ficha
            key={grupo.grupoId}
            titulo={nombreGrupo(grupo)}
            detalles={detallesDe(grupo, hoy)}
            accion={enlaceGrupo(grupo)}
          />
        ))}
      </ListaFichas>
      {hayMas ? (
        <p className="text-texto-suave">
          Ves los 50 que llegan primero. Los demás aparecerán a medida que estos terminen.
        </p>
      ) : null}
    </>
  );
}
