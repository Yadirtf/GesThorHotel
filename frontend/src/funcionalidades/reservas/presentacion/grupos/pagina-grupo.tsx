import { type ReactNode, useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { enPie, estadiaDelGrupo, type GrupoCompleto } from '../../dominio/grupo';
import { nombreGrupo } from '../../dominio/quien-es';
import type { ErrorBuscar } from '../../dominio/reserva';
import { textoFechas } from '../../dominio/textos-reserva';
import { type EnlacesDeFicha, useFichasReserva } from '../use-fichas-reserva';
import { textoHabitaciones, textoNumeros } from './textos-grupo';
import { useGrupo } from './use-grupos';
import { useRecienVendidas } from './use-vender-grupo';

export interface PropiedadesPaginaGrupo extends EnlacesDeFicha {
  readonly sede: AccesoListo['sede'];
  readonly grupoId: string;
  readonly conPin: boolean;
  readonly enlaceVolver: ReactNode;
  /** null con PIN: vender varias a la vez pide la contraseña. */
  readonly enlaceAgregar: ReactNode;
}

/** Un grupo: quién responde, cuándo vienen, cuánto suma y cada una de sus reservas. */
export function PaginaGrupo({ enlaceVolver, ...resto }: PropiedadesPaginaGrupo) {
  const { sede, grupoId } = resto;
  const { data, isFetching, refetch } = useGrupo(sede.sedeId, grupoId);
  return (
    <>
      {enlaceVolver}
      {!data ? (
        <CargandoFichas etiqueta="Cargando el grupo" />
      ) : data.ok ? (
        <Grupo {...resto} grupo={data.valor} />
      ) : (
        <GrupoSinCargar
          error={data.error}
          conPin={resto.conPin}
          cargando={isFetching}
          alReintentar={() => void refetch()}
        />
      )}
    </>
  );
}

export function GrupoSinCargar({
  error,
  conPin,
  cargando,
  alReintentar,
}: {
  readonly error: ErrorBuscar;
  readonly conPin: boolean;
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  if (error === 'no-encontrada') {
    return (
      <EstadoVacio
        nivel={1}
        icono="equipo"
        titulo="No encontramos ese grupo"
        descripcion={
          conPin
            ? 'Si ya terminó, entra con tu contraseña para verlo.'
            : 'Puede ser de otra sede. Míralo en la lista de grupos.'
        }
      />
    );
  }
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar el grupo">
      <p>
        {error === 'sin-conexion'
          ? 'Revisa tu internet.'
          : error === 'muy-seguido'
            ? 'Espera un minuto y vuelve a intentarlo.'
            : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
      </p>
      <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}

function Grupo({
  sede: { sedeId, nombre },
  grupo,
  conPin,
  enlaceAgregar,
  ...enlaces
}: Omit<PropiedadesPaginaGrupo, 'enlaceVolver' | 'grupoId'> & { readonly grupo: GrupoCompleto }) {
  const [recien, cambiarRecien] = useRecienVendidas(sedeId);
  const estadia = estadiaDelGrupo(grupo);
  const { hoy, ficha, desenlaces, dialogo } = useFichasReserva({
    ...{ sedeId, conPin, ...enlaces, fechasDelGrupo: estadia },
    alAbrir: () => {
      cambiarRecien(() => null);
    },
  });
  // Al salir de aquí, ya se vio.
  useEffect(
    () => () => {
      cambiarRecien(() => null);
    },
    [cambiarRecien],
  );
  const cuantas = enPie(grupo.reservas).length;
  return (
    <>
      <EncabezadoPagina
        antetitulo={nombre}
        titulo={nombreGrupo(grupo)}
        descripcion={
          estadia ? (
            <>
              <p>
                {grupo.responsable ? `Grupo ${grupo.numero} · ` : ''}
                {textoHabitaciones(cuantas)}, {textoFechas(estadia, hoy)}
              </p>
              <p>
                Hospedaje:{' '}
                <strong className="font-semibold text-texto tabular-nums">
                  {textoDinero(grupo.total)}
                </strong>
              </p>
            </>
          ) : (
            'Todas sus reservas están canceladas.'
          )
        }
        acciones={estadia && estadia.salida >= hoy ? enlaceAgregar : null}
      />
      {recien?.grupoId === grupo.grupoId ? (
        <ZonaEnfocada>
          <Quedaron grupo={grupo} recien={recien.reservas} />
        </ZonaEnfocada>
      ) : null}
      {desenlaces}
      <ListaFichas etiqueta="Reservas del grupo">{grupo.reservas.map(ficha)}</ListaFichas>
      {dialogo}
    </>
  );
}

function Quedaron({
  grupo,
  recien,
}: {
  readonly grupo: GrupoCompleto;
  readonly recien: readonly { readonly numero: number }[];
}) {
  const [primera] = recien;
  if (!primera) return null;
  return (
    <Aviso
      tono="exito"
      titulo={
        recien.length === 1
          ? `Quedó 1 habitación, reserva ${primera.numero}`
          : `Quedaron ${textoHabitaciones(recien.length)}, reservas ${textoNumeros(recien)}`
      }
    >
      <p className="font-medium">
        {grupo.responsable
          ? `Dale también el número: ${primera.numero}.`
          : `Dale el número ${primera.numero}. Con él encontrarán el grupo.`}
      </p>
    </Aviso>
  );
}
