import { type ReactNode, useEffect } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import type { AccesoListo } from '@/funcionalidades/acceso';

import {
  type ErrorDeHabitacion,
  loImpide,
  type LoImpide,
  type PreparacionDeCambio,
} from '../../dominio/cambio-habitacion';
import { hoyEnElHotel } from '../../dominio/estadia';
import { quienEs } from '../../dominio/quien-es';
import type { Reserva } from '../../dominio/reserva';
import { CambioEnDuda, YaCambio } from './desenlace';
import { type EnlacesDelCambio, FormularioCambio } from './formulario-cambio';
import { detalleSinLeer, POR_QUE_NO_CAMBIA } from './textos-cambio-habitacion';
import { useEnviarCambio } from './use-enviar-cambio';
import { usePrepararCambio } from './use-preparar-cambio';

export interface PropiedadesPaginaCambiarHabitacion extends EnlacesDelCambio {
  readonly sede: AccesoListo['sede'];
  readonly reservaId: string;
  /** La que ya se señaló en el calendario. */
  readonly propuesta: string | null;
  readonly enlaceVolver: ReactNode;
  readonly enlaceCheckIn: (paso: 'hacer' | 'ver') => ReactNode;
  readonly enlaceLimpieza: ReactNode;
  /** A donde se le agrega una noche. */
  readonly enlaceAlargar: (reserva: Reserva) => ReactNode;
  /** A su cuenta, donde se deshace el check-out; null si quien mira no atiende las cuentas. */
  readonly enlaceCuenta: ReactNode;
  /** Hay un cambio del que no se sabe si quedó. */
  readonly alPendiente: (pendiente: boolean) => void;
}

/** Pasar a otra habitación a quien ya está adentro, por el mismo precio (#103). */
export function PaginaCambiarHabitacion({
  sede,
  reservaId,
  propuesta,
  enlaceVolver,
  enlaceCheckIn,
  enlaceLimpieza,
  enlaceAlargar,
  enlaceCuenta,
  alPendiente,
  ...enlaces
}: PropiedadesPaginaCambiarHabitacion) {
  const lectura = usePrepararCambio(sede.sedeId, reservaId);
  const { preparacion, error, releer } = lectura;
  const envio = useEnviarCambio(sede.sedeId, releer, preparacion?.habitacion.habitacionId ?? null);
  const { duda, hecho, sinRespuesta } = envio;
  // Lo dice la lectura; si esa falló, lo dijo el rechazo.
  const impide = [error, envio.rechazo?.error ?? null].find(loImpide) ?? null;
  useEffect(() => {
    alPendiente(sinRespuesta);
  }, [alPendiente, sinRespuesta]);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Cambiar de habitación"
        descripcion={
          preparacion && !hecho ? <Quien {...preparacion} conDonde={!duda} /> : undefined
        }
      />
      {hecho ? (
        <YaCambio
          quien={preparacion ? quienEs(preparacion.reserva) : 'El huésped'}
          cual={hecho}
          enlaceCheckIn={enlaceCheckIn('ver')}
          enlaceLimpieza={enlaceLimpieza}
        />
      ) : duda ? (
        <CambioEnDuda envio={envio} />
      ) : impide ? (
        <NoCambia
          por={impide}
          {...{ enlaceCheckIn, enlaceAlargar, enlaceCuenta }}
          reserva={preparacion?.reserva ?? null}
          enlaceCalendario={enlaces.enlaceCalendario}
        />
      ) : preparacion && error !== 'sin-permiso' ? (
        <>
          {error ? <SinActualizar /> : null}
          <FormularioCambio {...enlaces} {...{ preparacion, propuesta, envio, releer }} />
        </>
      ) : (
        <SinLeer {...{ error }} cargando={lectura.cargando} releer={releer} />
      )}
    </>
  );
}

const Quien = ({
  reserva,
  habitacion,
  conDonde,
}: PreparacionDeCambio & {
  /** Con un cambio en duda no se sabe en cuál está. */
  readonly conDonde: boolean;
}) => (
  <>
    <p>
      {quienEs(reserva)} · {textoPersonas(reserva.personas)}
    </p>
    {conDonde ? (
      <p>
        Está en la {habitacion.numero} hasta el {textoDiaSemana(reserva.salida, hoyEnElHotel())}.
      </p>
    ) : null}
  </>
);

const SinActualizar = () => (
  <Aviso tono="advertencia" titulo="No se pudo actualizar" className="mb-4">
    Ves lo último que cargó. Se vuelve a intentar solo.
  </Aviso>
);

/** Por qué no se puede a ninguna, y lo que se hace en su lugar. */
function NoCambia({
  por,
  reserva,
  enlaceCheckIn,
  enlaceAlargar,
  enlaceCuenta,
  enlaceCalendario,
}: Pick<
  PropiedadesPaginaCambiarHabitacion,
  'enlaceCheckIn' | 'enlaceAlargar' | 'enlaceCuenta' | 'enlaceCalendario'
> & {
  readonly por: LoImpide;
  readonly reserva: Reserva | null;
}) {
  const enlace =
    por === 'sin-llegada'
      ? enlaceCheckIn('hacer')
      : por === 'sale-hoy'
        ? reserva
          ? enlaceAlargar(reserva)
          : enlaceCalendario
        : por === 'ya-salio'
          ? enlaceCuenta
          : null;
  return (
    <Aviso tono="advertencia" titulo={POR_QUE_NO_CAMBIA[por].titulo}>
      <p>{POR_QUE_NO_CAMBIA[por].detalle}</p>
      {enlace ? <div className="mt-3 flex flex-wrap">{enlace}</div> : null}
    </Aviso>
  );
}

const SinLeer = ({
  error,
  cargando,
  releer,
}: {
  readonly error: ErrorDeHabitacion | null;
  readonly cargando: boolean;
  readonly releer: () => Promise<void>;
}) =>
  error ? (
    <Aviso tono="peligro" titulo="No pudimos consultar las habitaciones">
      <p>{detalleSinLeer(error)}</p>
      <Boton
        variante="secundario"
        className="mt-3"
        cargando={cargando}
        onClick={() => void releer()}
      >
        Reintentar
      </Boton>
    </Aviso>
  ) : (
    <CargandoFichas etiqueta="Buscando qué hay libre" cantidad={2} />
  );
