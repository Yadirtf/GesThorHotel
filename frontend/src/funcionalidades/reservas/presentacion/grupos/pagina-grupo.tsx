import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ListaFichas } from '@/compartido/ui/lista-fichas';
import { textoNit } from '@/compartido/ui/texto-nit';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { cuantasApartadas } from '../../dominio/apartadas';
import { enPie, estadiaDelGrupo, type GrupoCompleto } from '../../dominio/grupo';
import { nombreGrupo } from '../../dominio/quien-es';
import type { Estadia } from '../../dominio/reserva';
import { textoFechas } from '../../dominio/textos-reserva';
import { type EnlacesDeFicha, useFichasReserva } from '../use-fichas-reserva';
import { type EnlaceConfirmar, LoApartado } from '../apartadas/lo-apartado';
import { textoVendidasYApartadas } from '../apartadas/textos-apartadas';
import { GrupoSinCargar } from './grupo-sin-cargar';
import { Quedaron } from './recien-quedaron';
import { VOLVER_A_USARLA } from './textos-grupo';
import { useGrupo } from './use-grupos';
import { useRecienVendidas } from './use-vender-grupo';

export interface PropiedadesPaginaGrupo extends EnlacesDeFicha {
  readonly sede: AccesoListo['sede'];
  readonly grupoId: string;
  readonly conPin: boolean;
  /** Nadie ha dejado un pago por el grupo, y quien mira atiende las cuentas. */
  readonly sinAnticipo: boolean;
  readonly enlaceVolver: ReactNode;
  /** null con PIN: vender varias a la vez pide la contraseña. Con algo apartado, lo principal es confirmarlo. */
  readonly enlaceAgregar: (principal: boolean) => ReactNode;
  readonly enlaceApartar: ReactNode;
  readonly enlaceConfirmar: EnlaceConfirmar;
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

function Grupo({
  sede: { sedeId, nombre },
  grupo,
  conPin,
  sinAnticipo,
  enlaceAgregar,
  enlaceApartar,
  enlaceConfirmar,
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
  // Sin reservas y con lo apartado vencido, todavía pueden llamar a confirmar.
  const sigue = estadia ? estadia.salida >= hoy : grupo.reservas.length === 0;
  const archivada = grupo.empresa?.archivada === true;
  return (
    <>
      <EncabezadoPagina
        antetitulo={nombre}
        titulo={nombreGrupo(grupo)}
        descripcion={<Resumen {...{ grupo, estadia, hoy }} />}
        acciones={
          sigue && !archivada ? (
            <>
              {enlaceApartar}
              {enlaceAgregar(grupo.apartadas.length === 0)}
            </>
          ) : null
        }
      />
      {sinAnticipo ? <SinAnticipo varias={enPie(grupo.reservas).length > 1} /> : null}
      {sigue && archivada ? <EmpresaArchivada /> : null}
      {recien?.grupoId === grupo.grupoId ? (
        <ZonaEnfocada>
          <Quedaron grupo={grupo} recien={recien.reservas} />
        </ZonaEnfocada>
      ) : null}
      <LoApartado
        {...{ sedeId, grupo, hoy, conPin }}
        enlaceConfirmar={archivada ? null : enlaceConfirmar}
      />
      {desenlaces}
      {grupo.reservas.length > 0 ? (
        <ListaFichas etiqueta="Reservas del grupo">{grupo.reservas.map(ficha)}</ListaFichas>
      ) : null}
      {dialogo}
    </>
  );
}

const EmpresaArchivada = () => (
  <Aviso tono="advertencia" titulo="La empresa de este grupo ya no está activa">
    No se puede agregar, apartar ni confirmar. {VOLVER_A_USARLA}
  </Aviso>
);

const SinAnticipo = ({ varias }: { readonly varias: boolean }) => (
  <Aviso tono="advertencia" titulo="Sin anticipo">
    {varias
      ? 'Regístralo en cualquiera de sus reservas y cubre a todo el grupo. Si es más de lo que vale una, repártelo.'
      : 'Nadie ha dejado un pago por este grupo.'}
  </Aviso>
);

/** Cuántas habitaciones, cuándo y cuánto suman las reservadas. */
function Resumen({
  grupo,
  estadia,
  hoy,
}: {
  readonly grupo: GrupoCompleto;
  readonly estadia: Estadia | null;
  readonly hoy: Fecha;
}) {
  const cuantas = enPie(grupo.reservas).length;
  const guardadas = grupo.apartadas.reduce((suma, lote) => suma + cuantasApartadas(lote), 0);
  if (!estadia) {
    return grupo.reservas.length > 0
      ? 'Todas sus reservas están canceladas.'
      : 'Lo que tenía apartado ya volvió a la venta.';
  }
  return (
    <>
      <p>
        {grupo.responsable ? `Grupo ${grupo.numero} · ` : ''}
        {textoVendidasYApartadas(cuantas, guardadas)}, {textoFechas(estadia, hoy)}
      </p>
      {grupo.empresa?.nit ? <p>{textoNit(grupo.empresa.nit)}</p> : null}
      {cuantas > 0 ? (
        <p>
          Hospedaje{guardadas > 0 ? ' de las reservadas' : ''}:{' '}
          <strong className="font-semibold text-texto tabular-nums">
            {textoDinero(grupo.total)}
          </strong>
        </p>
      ) : null}
    </>
  );
}
