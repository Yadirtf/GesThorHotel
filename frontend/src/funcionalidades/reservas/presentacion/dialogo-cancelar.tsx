import type { Fecha } from '@gesthor/dominio';
import { useEffect, useRef, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import {
  type Cancelacion,
  type CostoDeCancelar,
  type ErrorCancelar,
  esIncierto,
  opcionDe,
  sinSalida,
} from '../dominio/cancelacion';
import type { Pregunta } from '../dominio/envio-cancelar';
import { Cobro, ErrorDelHotel, FalloCosto, FalloEnvio } from './partes-cancelar';
import { descripcionDe, textoCobro, textosDe } from './textos-cancelar';
import { type useCancelar, useCostoDeCancelar } from './use-cancelar';

/** Cuánto se cobra y, sabiéndolo, si se cancela o se marca que no llegó (#95). */
export function DialogoCancelar({
  pregunta: { reserva, accion },
  cancelar: { envio, enviar, cerrar, actualizar },
  sedeId,
  hoy,
  conPin,
}: {
  readonly pregunta: Pregunta;
  readonly cancelar: ReturnType<typeof useCancelar>;
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly conPin: boolean;
}) {
  const [porElHotel, setPorElHotel] = useState(false);
  const { respuesta, reintentar } = useCostoDeCancelar(sedeId, reserva.reservaId);
  const costo = respuesta?.ok ? respuesta.valor : null;
  const opcion = costo && opcionDe(costo, accion, porElHotel);
  const error = envio?.error ?? null;
  const bloqueo = porQueNoSigue({ error, costo, opcion, conPin });
  const elegida = bloqueo ? null : opcion;
  const cambio = error === 'cobro-cambio';
  const fallo = bloqueo ?? (cambio ? null : error);
  const volver = () => {
    cerrar();
    // Lo que muestra la lista ya no es lo que hay.
    if (bloqueo ?? respuesta?.ok === false) actualizar();
  };
  return (
    <Dialogo
      abierto
      alCerrar={volver}
      titulo={textosDe(accion, reserva).titulo}
      descripcion={descripcionDe(reserva, hoy)}
      acciones={
        <>
          <Boton variante="secundario" onClick={volver}>
            Volver
          </Boton>
          {elegida ? <Confirmar {...{ reserva, accion, envio, enviar }} opcion={elegida} /> : null}
        </>
      }
    >
      {respuesta ? null : <p role="status">Calculando si hay cobro…</p>}
      {respuesta?.ok === false ? (
        <FalloCosto error={respuesta.error} numero={reserva.numero} alReintentar={reintentar} />
      ) : null}
      {costo && elegida ? (
        <Cobro texto={textoCobro(elegida, costo, reserva, hoy)} opcion={elegida} cambio={cambio} />
      ) : null}
      {costo && accion === 'cancelar' && (!envio || cambio) ? (
        <ErrorDelHotel costo={costo} marcado={porElHotel} alMarcar={setPorElHotel} />
      ) : null}
      {fallo ? (
        <ZonaEnfocada key={fallo}>
          <FalloEnvio {...{ error: fallo, accion, reserva }} />
        </ZonaEnfocada>
      ) : null}
      {elegida ? <p className="text-texto-suave">{textosDe(accion, reserva).pie}</p> : null}
    </Dialogo>
  );
}

function porQueNoSigue({
  error,
  costo,
  opcion,
  conPin,
}: {
  readonly error: ErrorCancelar | null;
  readonly costo: CostoDeCancelar | null;
  readonly opcion: Cancelacion | null;
  readonly conPin: boolean;
}): ErrorCancelar | null {
  if (costo && !opcion) return 'fuera-de-plazo';
  if (conPin && opcion && opcion.motivo !== 'huesped') return 'pide-contrasena';
  return error && sinSalida(error) ? error : null;
}

/** El botón cambia de sentido bajo el dedo: un toque que ya iba en camino no confirma el cobro nuevo. */
const TOQUE_EN_CAMINO_MS = 500;

function Confirmar({
  reserva,
  accion,
  opcion,
  envio,
  enviar,
}: Pregunta & {
  readonly opcion: Cancelacion;
  readonly envio: ReturnType<typeof useCancelar>['envio'];
  readonly enviar: (cancelacion: Cancelacion) => void;
}) {
  const textos = textosDe(accion, reserva);
  const enviando = envio?.error === null;
  const cambio = envio?.error === 'cobro-cambio';
  const aparecio = useRef(0);
  useEffect(() => {
    if (cambio) aparecio.current = performance.now();
  }, [cambio]);
  const texto = () => {
    if (enviando) return textos.enviando;
    if (cambio && accion === 'cancelar') return 'Ya se lo dije: cancelar';
    return envio?.error && esIncierto(envio.error) ? 'Reintentar' : textos.boton;
  };
  return (
    <Boton
      variante="peligro"
      cargando={enviando}
      onClick={() => {
        if (cambio && performance.now() - aparecio.current < TOQUE_EN_CAMINO_MS) return;
        enviar(opcion);
      }}
    >
      {texto()}
    </Boton>
  );
}
