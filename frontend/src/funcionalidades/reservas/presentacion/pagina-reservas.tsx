import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useEffect } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { FiltroFichas } from '@/compartido/ui/filtro-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { vistaDe } from '../dominio/bandeja';
import type { GrupoDeReserva } from '../dominio/quien-es';
import { AvisoEnvio } from './aviso-envio';
import { BuscarReserva } from './buscar-reserva';
import { ListaGrupos } from './grupos/lista-grupos';
import { UltimasReservas } from './ultimas-reservas';
import { useBandeja } from './use-bandeja';
import { type EnlacesDeFicha, useFichasReserva } from './use-fichas-reserva';
import { useRetomar } from './use-nueva-reserva';

export type VistaReservas = 'ultimas' | 'grupos';
const VISTAS = [
  { valor: 'ultimas', texto: 'Últimas' },
  { valor: 'grupos', texto: 'Grupos' },
];

export interface PropiedadesPaginaReservas extends EnlacesDeFicha {
  readonly sede: AccesoListo['sede'];
  /** Con PIN no se ven las que ya terminaron, ni la lista de grupos, ni se cancela sin cobro. */
  readonly conPin: boolean;
  readonly vista: VistaReservas;
  readonly alCambiarVista: (vista: VistaReservas) => void;
  /** La que se eligió en el buscador de la barra; `vez` cambia aunque se elija la misma. */
  readonly buscada: { readonly numero: number; readonly vez: string } | null;
  readonly enlaceNueva: (texto: string) => ReactNode;
  readonly enlaceGrupo: (grupo: GrupoDeReserva) => ReactNode;
  readonly enlaceNuevoGrupo: (texto: string) => ReactNode;
  /** A guardar habitaciones para un grupo que aún no confirma. */
  readonly enlaceApartar: ReactNode;
  readonly alRetomar: () => void;
}

/** Las últimas reservas creadas, buscar una y cancelarla; arriba, cómo va la que se acaba de pedir. */
export function PaginaReservas({
  sede: { sedeId, nombre },
  conPin,
  vista,
  alCambiarVista,
  buscada,
  enlaceNueva,
  enlaceGrupo,
  enlaceNuevoGrupo,
  enlaceApartar,
  alRetomar,
  ...enlaces
}: PropiedadesPaginaReservas) {
  const { olvidarConfirmadas } = useBandeja(sedeId);
  const { hoy, ficha, desenlaces, dialogo, olvidarHecha } = useFichasReserva({
    ...{ sedeId, conPin, enlaceGrupo, ...enlaces },
    // «Quedó la reserva» no puede seguir a la vista encima de la misma cancelada.
    alAbrir: olvidarConfirmadas,
  });
  const verGrupos = vista === 'grupos' && !conPin;
  const deGrupos = (
    <>
      {enlaceApartar}
      {enlaceNuevoGrupo('Reservar un grupo')}
    </>
  );
  return (
    <>
      <EncabezadoPagina
        antetitulo={nombre}
        titulo="Reservas"
        descripcion={
          verGrupos ? 'Los grupos que están o que van a llegar.' : 'Las últimas que se han hecho.'
        }
        acciones={verGrupos ? deGrupos : enlaceNueva('Crear una reserva')}
      />
      <Envios sedeId={sedeId} hoy={hoy} alRetomar={alRetomar} />
      {desenlaces}
      <BuscarReserva
        key={buscada?.vez}
        inicial={buscada?.numero ?? null}
        sedeId={sedeId}
        conPin={conPin}
        ficha={ficha}
        alBuscar={olvidarHecha}
      >
        {conPin ? null : <QueVer vista={vista} alCambiarVista={alCambiarVista} />}
        {verGrupos ? (
          <ListaGrupos sedeId={sedeId} enlaceGrupo={enlaceGrupo} enlaceNuevo={enlaceNuevoGrupo} />
        ) : (
          <UltimasReservas sedeId={sedeId} ficha={ficha} enlaceNueva={enlaceNueva} />
        )}
      </BuscarReserva>
      {dialogo}
    </>
  );
}

const QueVer = ({
  vista,
  alCambiarVista,
}: Pick<PropiedadesPaginaReservas, 'vista' | 'alCambiarVista'>) => (
  <FiltroFichas
    etiqueta="Qué ver"
    opciones={VISTAS}
    elegida={vista}
    alElegir={(valor) => {
      alCambiarVista(valor === 'grupos' ? 'grupos' : 'ultimas');
    }}
  />
);

function Envios({
  sedeId,
  hoy,
  alRetomar,
}: {
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly alRetomar: () => void;
}) {
  const { envios, quitar, reintentar, olvidarConfirmadas } = useBandeja(sedeId);
  const { retomar, hayOtra } = useRetomar(sedeId);
  // Al salir de aquí, la que quedó ya se vio.
  useEffect(() => olvidarConfirmadas, [olvidarConfirmadas]);
  return envios.toReversed().map((envio) => (
    // Cada cambio de estado se anuncia; un reintento no cambia lo que se ve.
    <ZonaEnfocada key={`${envio.pedido.reservaId}-${vistaDe(envio)}`}>
      <AvisoEnvio
        envio={envio}
        hoy={hoy}
        hayOtra={hayOtra}
        alReintentar={reintentar}
        alRetomar={() => {
          retomar(envio);
          alRetomar();
        }}
        alDescartar={() => {
          quitar(envio.pedido.reservaId);
        }}
      />
    </ZonaEnfocada>
  ));
}
