import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Casilla } from '@/compartido/ui/casilla';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import {
  type Accion,
  type Cancelacion,
  type CostoDeCancelar,
  type ErrorCancelar,
  esIncierto,
  sinSalida,
} from '../dominio/cancelacion';
import type { Reserva } from '../dominio/reserva';
import { textoFalloCancelar } from './textos-cancelar';
import type { TextoAviso } from './textos-precio';

/** Lo que se le dice al huésped antes de confirmar. */
export function Cobro({
  texto: { titulo, detalle },
  opcion,
  cambio,
}: {
  readonly texto: TextoAviso;
  readonly opcion: Cancelacion;
  readonly cambio: boolean;
}) {
  const cobra = !opcion.penalidad.esCero();
  const esperaRespuesta = opcion.motivo !== 'no-show';
  const aviso = (
    <Aviso
      tono={cobra ? 'advertencia' : 'info'}
      titulo={cambio ? `Ahora ${titulo.charAt(0).toLowerCase()}${titulo.slice(1)}` : titulo}
    >
      {cambio ? (
        <p>
          {esperaRespuesta
            ? 'El cobro cambió mientras hablaban. La reserva sigue activa: díselo antes de seguir.'
            : 'El cobro cambió. La reserva sigue activa: revisa el valor antes de seguir.'}
        </p>
      ) : null}
      <p>{detalle}</p>
      {cobra ? (
        <p>
          {esperaRespuesta && !cambio ? 'Díselo antes de confirmar. ' : ''}
          Queda en la cuenta de la reserva: no se cobra ahora.
        </p>
      ) : null}
    </Aviso>
  );
  return cambio ? <ZonaEnfocada>{aviso}</ZonaEnfocada> : aviso;
}

/** Solo cuando hay algo que dejar de cobrar: sin cobro, saber de quién fue el error no cambia nada. */
export function ErrorDelHotel({
  costo: { opciones },
  marcado,
  alMarcar,
}: {
  readonly costo: CostoDeCancelar;
  readonly marcado: boolean;
  readonly alMarcar: (marcado: boolean) => void;
}) {
  const cobra = opciones.some((o) => o.motivo === 'huesped' && !o.penalidad.esCero());
  if (!cobra || !opciones.some((o) => o.motivo === 'hotel')) return null;
  return (
    <Casilla
      etiqueta="Fue por un error o problema del hotel: cancelar sin cobro"
      checked={marcado}
      onChange={(e) => {
        alMarcar(e.target.checked);
      }}
    />
  );
}

/** No se pudo saber cuánto se cobra: sin eso no se cancela. */
export function FalloCosto({
  error,
  numero,
  alReintentar,
}: {
  readonly error: ErrorCancelar;
  readonly numero: number;
  readonly alReintentar: () => void;
}) {
  const { titulo, detalle } = textoFalloCancelar(error, numero);
  if (sinSalida(error)) {
    return (
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    );
  }
  return (
    <Aviso tono="peligro" titulo="No pudimos calcular el cobro">
      <p>{esIncierto(error) ? `${detalle} La reserva sigue igual.` : detalle}</p>
      <Boton variante="secundario" className="mt-3" onClick={alReintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}

/** Qué pasó con lo que se mandó. */
export function FalloEnvio({
  error,
  accion,
  reserva: { numero, cancelable },
}: {
  readonly error: ErrorCancelar;
  readonly accion: Accion;
  readonly reserva: Reserva;
}) {
  if (esIncierto(error)) {
    const hecha = accion === 'cancelar' ? 'cancelada' : 'marcada';
    return (
      <Aviso tono="advertencia" titulo={`No sabemos si quedó ${hecha}`}>
        <p>No la des por {hecha} todavía. Reintentar no lo hace dos veces.</p>
      </Aviso>
    );
  }
  const { titulo, detalle } = textoFalloCancelar(error, numero);
  return (
    <Aviso tono="advertencia" titulo={titulo}>
      <p>{detalle}</p>
      {error === 'pide-contrasena' && cancelable.includes('no-show') ? (
        <p>Si el huésped no llegó, vuelve y usa «No llegó».</p>
      ) : null}
    </Aviso>
  );
}
