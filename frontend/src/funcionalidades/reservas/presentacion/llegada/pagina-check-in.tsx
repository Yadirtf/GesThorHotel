import { type ReactNode, useState } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { hoyEnElHotel, nocheEnElHotel } from '../../dominio/estadia';
import { type Preparacion, quedoEnDuda } from '../../dominio/llegada';
import { quienEs } from '../../dominio/quien-es';
import type { Reserva } from '../../dominio/reserva';
import { textoEstadia } from '../../dominio/textos-reserva';
import { FalloLlegada } from './fallo-llegada';
import { type EnlacesDeHuesped, PorLlegar } from './por-llegar';
import type { MarcarLimpia } from './seccion-habitacion';
import { textoFalloLlegada } from './textos-llegada';
import { type CheckIn, useCheckIn, usePreparacion } from './use-llegada';
import { YaAlojado } from './ya-alojado';

export interface PropiedadesPaginaCheckIn extends EnlacesDeHuesped {
  readonly sede: AccesoListo['sede'];
  readonly reservaId: string;
  readonly conPin: boolean;
  readonly enlaceVolver: ReactNode;
  /** null si quien mira no atiende las cuentas. */
  readonly enlaceCuenta: (reserva: Reserva) => ReactNode;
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
  conPin,
  preparacion,
  leidaEn,
  checkIn,
  releer,
  alPrestar,
  enlaceCuenta,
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
  const [hoy] = useState(hoyEnElHotel);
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
        descripcion={
          <>
            <p>
              {reserva.huesped === null ? '' : `Reserva ${reserva.numero} · `}
              {reserva.tipo} · {textoPersonas(reserva.personas)}
            </p>
            <p>{textoEstadia(reserva, hoy)}</p>
          </>
        }
      />
      <ComoQuedo {...{ checkIn, preparacion }} />
      {llegada ? (
        <YaAlojado
          key={llegada.llegadaId}
          {...{ preparacion, llegada, leidaEn, checkIn, conPin, releer, alPrestar, ...enlaces }}
          {...{ sedeId: sede.sedeId, termino: reserva.salida < hoy }}
          autoriza={sede.permisos.includes('reservas.deshacer_llegada')}
          enlaceCuenta={enlaceCuenta(reserva)}
        />
      ) : noSePuede ? (
        <Aviso tono="advertencia" titulo={textoFalloLlegada(noSePuede).titulo}>
          {textoFalloLlegada(noSePuede).detalle}
        </Aviso>
      ) : (
        <PorLlegar {...{ preparacion, hoy, noche, checkIn, releer, marcarLimpia, ...enlaces }} />
      )}
    </>
  );
}

function porQueNo({ cancelacion, entrada, salida }: Reserva, hoy: string) {
  if (cancelacion) return 'ya-no-activa';
  if (entrada > hoy) return 'aun-no';
  return salida < hoy ? 'ya-paso' : null;
}

/** Lo último que se mandó. Si quedó en duda y al volver a leer ya estaba, quedó. */
function ComoQuedo({
  checkIn: { fallo, hecho, llegadaId },
  preparacion: { reserva, habitacion },
}: {
  readonly checkIn: CheckIn;
  readonly preparacion: Preparacion;
}) {
  const { llegada } = reserva;
  const quedo = llegada?.llegadaId === llegadaId;
  const enDuda = fallo !== null && quedoEnDuda(fallo.error);
  const registrada =
    hecho === 'registrar' || (enDuda && fallo.que === 'registrar' && quedo && reserva.huesped);
  if (llegada && registrada) {
    const quien = reserva.huesped ?? `La reserva ${reserva.numero}`;
    return (
      <ZonaEnfocada key={`${llegada.llegadaId}-${quien}`}>
        <Aviso tono="exito" titulo={`${quien} ya está en la ${habitacion.numero}`} />
      </ZonaEnfocada>
    );
  }
  if (!llegada && (hecho === 'deshacer' || (enDuda && fallo.que === 'deshacer'))) {
    return (
      <ZonaEnfocada key="deshecho">
        <Aviso tono="exito" titulo="Se deshizo el check-in">
          La reserva vuelve a quedar por llegar.
        </Aviso>
      </ZonaEnfocada>
    );
  }
  // Al deshacer, lo que falle se dice en su pregunta.
  if (!fallo || fallo.que === 'deshacer') return null;
  if (fallo.error === 'deshecha' && llegada) return null;
  return (
    <ZonaEnfocada key={fallo.error}>
      <FalloLlegada {...fallo} />
    </ZonaEnfocada>
  );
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
