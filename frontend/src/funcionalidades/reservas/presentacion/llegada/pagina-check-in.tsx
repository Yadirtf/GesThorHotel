import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { hoyEnElHotel, nocheEnElHotel } from '../../dominio/estadia';
import { type Preparacion, seOlvido } from '../../dominio/llegada';
import { quienEs } from '../../dominio/quien-es';
import type { Reserva } from '../../dominio/reserva';
import { textoEstadia } from '../../dominio/textos-reserva';
import { ComoQuedo } from './como-quedo';
import { type EnlacesDeHuesped, PorLlegar } from './por-llegar';
import type { MarcarLimpia } from './seccion-habitacion';
import { textoFalloLlegada } from './textos-llegada';
import { type CheckIn, useCheckIn, usePreparacion } from './use-llegada';
import { YaAlojado } from './ya-alojado';

export interface PropiedadesPaginaCheckIn extends EnlacesDeHuesped {
  readonly sede: AccesoListo['sede'];
  readonly reservaId: string;
  readonly conPin: boolean;
  /** Se acaba de recibir sin reserva (#103): se dice cómo quedó. */
  readonly recienRecibido?: boolean;
  readonly enlaceVolver: ReactNode;
  /** null si quien mira no atiende las cuentas. */
  readonly enlaceCuenta: (reserva: Reserva) => ReactNode;
  /** Pasar a otra a quien ya está adentro (#103). */
  readonly enlaceHabitacion: ReactNode;
  /** null si quien mira no marca habitaciones. */
  readonly marcarLimpia: MarcarLimpia | null;
  /** Mientras el equipo está en manos del huésped, «Atrás» no sale de aquí. */
  readonly bloquearAtras: (bloquear: boolean) => void;
}

/** Recibir a quien llega: quién es, a cuál habitación va, y entregarle la llave (#98). */
export function PaginaCheckIn(propiedades: PropiedadesPaginaCheckIn) {
  const { sede, reservaId, enlaceVolver, bloquearAtras } = propiedades;
  /** Mientras el huésped firma, lo que había: una lectura que llegue tarde no le cierra la hoja. */
  const [prestada, setPrestada] = useState<Preparacion | null>(null);
  const lectura = usePreparacion(sede.sedeId, reservaId, prestada !== null);
  const { error, cargando, releer } = lectura;
  const preparacion = prestada ?? lectura.preparacion;
  const checkIn = useCheckIn(sede.sedeId, reservaId, releer);
  if (!preparacion) {
    return (
      <>
        {enlaceVolver}
        <EncabezadoPagina antetitulo={sede.nombre} titulo="Check-in" />
        {error ? (
          <NoCargo {...{ error, cargando }} alReintentar={() => void releer()} />
        ) : (
          <CargandoFichas etiqueta="Cargando la reserva" cantidad={2} />
        )}
      </>
    );
  }
  return (
    <>
      {enlaceVolver}
      {error ? (
        <Aviso tono="advertencia" titulo="No se pudo actualizar" className="mb-4">
          Ves lo último que cargó. Se vuelve a intentar solo.
        </Aviso>
      ) : null}
      <DeLaReserva
        {...propiedades}
        {...{ preparacion, checkIn, releer }}
        alPrestar={(ahora) => {
          setPrestada(ahora ? preparacion : null);
          bloquearAtras(ahora);
        }}
        leidaEn={lectura.leidaEn}
      />
    </>
  );
}

function DeLaReserva({
  sede,
  recienRecibido = false,
  conPin,
  preparacion,
  leidaEn,
  checkIn,
  releer,
  alPrestar,
  enlaceCuenta,
  enlaceHabitacion,
  marcarLimpia,
  enlaceContacto,
  claseEnlace,
  alPendiente,
}: PropiedadesPaginaCheckIn & {
  readonly preparacion: Preparacion;
  readonly leidaEn: number;
  readonly checkIn: CheckIn;
  readonly releer: () => Promise<void>;
  readonly alPrestar: (prestado: boolean) => void;
}) {
  // Se vuelve a mirar con cada lectura: a medianoche cambia lo que se puede anotar.
  const hoy = hoyEnElHotel();
  const [noche] = useState(nocheEnElHotel);
  const { reserva } = preparacion;
  const { llegada } = reserva;
  const enlaces = { enlaceContacto, claseEnlace, alPendiente };
  const noSePuede = llegada ? null : porQueNo(reserva, hoy);
  return (
    <>
      <EncabezadoPagina
        antetitulo={`Check-in · ${sede.nombre}`}
        titulo={quienEs(reserva)}
        descripcion={<QueReservo {...{ reserva, hoy }} />}
      />
      <ComoQuedo {...{ checkIn, preparacion, hoy, recienRecibido }} />
      {llegada ? (
        <YaAlojado
          key={llegada.llegadaId}
          {...{ preparacion, llegada, leidaEn, checkIn, conPin, releer, alPrestar, ...enlaces }}
          {...{ sedeId: sede.sedeId, hoy }}
          autoriza={sede.permisos.includes('reservas.deshacer_llegada')}
          enlaceCuenta={enlaceCuenta(reserva)}
          enlaceHabitacion={enlaceHabitacion}
        />
      ) : noSePuede ? (
        <Aviso tono="advertencia" titulo={textoFalloLlegada(noSePuede).titulo}>
          {textoFalloLlegada(noSePuede).detalle}
        </Aviso>
      ) : (
        <PorLlegar
          key={seOlvido(reserva, hoy) ? 'olvidada' : 'llega'}
          {...{ preparacion, hoy, noche, checkIn, releer, marcarLimpia, ...enlaces }}
        />
      )}
    </>
  );
}

const QueReservo = ({ reserva, hoy }: { readonly reserva: Reserva; readonly hoy: Fecha }) => (
  <>
    <p>
      {reserva.huesped === null ? '' : `Reserva ${reserva.numero} · `}
      {reserva.tipo} · {textoPersonas(reserva.personas)}
    </p>
    <p>{textoEstadia(reserva, hoy)}</p>
  </>
);

function porQueNo(reserva: Reserva, hoy: Fecha) {
  const { cancelacion, entrada, salida } = reserva;
  if (cancelacion) return 'ya-no-activa';
  if (entrada > hoy) return 'aun-no';
  return salida < hoy && !seOlvido(reserva, hoy) ? 'ya-paso' : null;
}

function NoCargo({
  error,
  cargando,
  alReintentar,
}: {
  readonly error: Parameters<typeof textoFalloLlegada>[0];
  readonly cargando: boolean;
  readonly alReintentar: () => void;
}) {
  const { titulo, detalle } = textoFalloLlegada(error);
  return (
    <Aviso tono="peligro" titulo={titulo}>
      <p>{detalle}</p>
      {error === 'no-encontrada' ? null : (
        <Boton variante="secundario" className="mt-3" cargando={cargando} onClick={alReintentar}>
          Reintentar
        </Boton>
      )}
    </Aviso>
  );
}
