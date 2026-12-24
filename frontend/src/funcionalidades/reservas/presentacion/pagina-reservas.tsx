import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useEffect } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { FiltroFichas } from '@/compartido/ui/filtro-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { vistaDe } from '../dominio/bandeja';
import type { GrupoDeReserva } from '../dominio/quien-es';
import type { Reserva } from '../dominio/reserva';
import { AvisoEnvio } from './aviso-envio';
import { BuscarReserva } from './buscar-reserva';
import { ListaGrupos } from './grupos/lista-grupos';
import { UltimasReservas } from './ultimas-reservas';
import { useBandeja } from './use-bandeja';
import { type EnlacesDeFicha, useFichasReserva } from './use-fichas-reserva';
import { useRetomar } from './use-nueva-reserva';

export type VistaReservas = 'ultimas' | 'sin-anticipo' | 'grupos';
const DESCRIPCIONES: Readonly<Record<VistaReservas, string>> = {
  ultimas: 'Las últimas que se han hecho.',
  'sin-anticipo': 'Las que vienen y no han dejado ningún pago.',
  grupos: 'Los grupos que están o que van a llegar.',
};

/** Las que no han dejado un pago. Lo cuenta otra funcionalidad: aquí solo se muestra. */
export interface VistaSinAnticipo {
  /** null: no se sabe, o son más de las que caben. */
  readonly cantidad: number | null;
  readonly lista: ReactNode;
}

export interface PropiedadesPaginaReservas extends EnlacesDeFicha {
  readonly sede: AccesoListo['sede'];
  /** Con PIN no se ven las que ya terminaron, ni la lista de grupos, ni se cancela sin cobro. */
  readonly conPin: boolean;
  readonly vista: VistaReservas;
  /** null: quien mira no atiende las cuentas. */
  readonly sinAnticipo: VistaSinAnticipo | null;
  readonly enlaceAnticipo: (reserva: Reserva) => ReactNode;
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
  vista: pedida,
  sinAnticipo,
  enlaceAnticipo,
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
  const vista = conPin || (pedida === 'sin-anticipo' && !sinAnticipo) ? 'ultimas' : pedida;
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
        descripcion={DESCRIPCIONES[vista]}
        acciones={vista === 'grupos' ? deGrupos : enlaceNueva('Crear una reserva')}
      />
      <Envios {...{ sedeId, hoy, enlaceAnticipo, alRetomar }} />
      {desenlaces}
      <BuscarReserva
        key={buscada?.vez}
        inicial={buscada?.numero ?? null}
        sedeId={sedeId}
        conPin={conPin}
        ficha={ficha}
        alBuscar={olvidarHecha}
      >
        {conPin ? null : <QueVer {...{ vista, sinAnticipo, alCambiarVista }} />}
        {vista === 'sin-anticipo' ? (
          sinAnticipo?.lista
        ) : vista === 'grupos' ? (
          <ListaGrupos sedeId={sedeId} enlaceGrupo={enlaceGrupo} enlaceNuevo={enlaceNuevoGrupo} />
        ) : (
          <UltimasReservas sedeId={sedeId} ficha={ficha} enlaceNueva={enlaceNueva} />
        )}
      </BuscarReserva>
      {dialogo}
    </>
  );
}

/** Lo que venga en la dirección: si no es una de las vistas, las últimas. */
export const leerVistaReservas = (valor: unknown): VistaReservas =>
  valor === 'grupos' || valor === 'sin-anticipo' ? valor : 'ultimas';

const QueVer = ({
  vista,
  sinAnticipo,
  alCambiarVista,
}: Pick<PropiedadesPaginaReservas, 'vista' | 'sinAnticipo' | 'alCambiarVista'>) => (
  <FiltroFichas
    etiqueta="Qué ver"
    opciones={[
      { valor: 'ultimas', texto: 'Últimas' },
      ...(sinAnticipo
        ? [
            {
              ...{ valor: 'sin-anticipo', texto: 'Sin anticipo' },
              ...(sinAnticipo.cantidad !== null && { cantidad: sinAnticipo.cantidad }),
            },
          ]
        : []),
      { valor: 'grupos', texto: 'Grupos' },
    ]}
    elegida={vista}
    alElegir={(valor) => {
      alCambiarVista(leerVistaReservas(valor));
    }}
  />
);

function Envios({
  sedeId,
  hoy,
  enlaceAnticipo,
  alRetomar,
}: Pick<PropiedadesPaginaReservas, 'enlaceAnticipo'> & {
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
        enlaceAnticipo={enlaceAnticipo}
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
