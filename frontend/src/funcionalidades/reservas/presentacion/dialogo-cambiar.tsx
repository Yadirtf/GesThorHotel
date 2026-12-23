import type { Fecha } from '@gesthor/dominio';
import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';

import {
  type CotizacionDeCambio,
  type ErrorCambio,
  esDudoso,
  type HabitacionPosible,
  lugarPedido,
  noTieneArreglo,
  otrasFechas,
  type ReservaPorCambiar,
  yaEmpezo,
} from '../dominio/cambio';
import type { Estadia } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { CamposCambio, type LugarEscrito } from './campos-cambio';
import { FalloCambio, TotalDelCambio } from './partes-cambio';
import { type useCambiar, useCotizacionDeCambio } from './use-cambiar';

export interface HabitacionesPosibles {
  /** Las que se sabe que están libres esas noches y donde caben, con la suya y la elegida. */
  readonly habitaciones: readonly HabitacionPosible[];
  /** Lo que haya que decir de la lista. */
  readonly ayuda?: string;
}

interface PropiedadesDialogoCambiar {
  readonly reserva: ReservaPorCambiar;
  readonly cambiar: ReturnType<typeof useCambiar>;
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly conPin: boolean;
  readonly habitacionesPara: (noches: Estadia, elegida: string) => HabitacionesPosibles;
  /** Las noches que se piden, cada vez que cambian: pueden no estar a la vista. */
  readonly alElegirNoches: (noches: Estadia) => void;
}

/** Lo elegido, cómo quedaría y por qué no se puede, si es el caso. */
function useLoElegido({
  reserva: { reservaId, lugar: antes },
  cambiar: { error, propuesto },
  sedeId,
  hoy,
  conPin,
}: PropiedadesDialogoCambiar) {
  const [escrito, setEscrito] = useState<LugarEscrito>(propuesto ?? antes);
  const pedido = lugarPedido(escrito, antes, hoy);
  const { respuesta, reintentar } = useCotizacionDeCambio(sedeId, reservaId, pedido);
  const cotizacion = respuesta?.ok ? respuesta.valor : null;
  const baja = cotizacion?.total.esMenorQue(cotizacion.totalAntes) === true;
  const alMirar = respuesta?.ok === false ? respuesta.error : null;
  const fallo: ErrorCambio | null = error ?? alMirar ?? (conPin && baja ? 'pide-contrasena' : null);
  return { escrito, setEscrito, pedido, respuesta, reintentar, cotizacion, fallo };
}

/** Pasar una reserva a otra habitación, a otras fechas o las dos cosas, viendo antes cómo queda el total (#85). */
export function DialogoCambiar(propiedades: PropiedadesDialogoCambiar) {
  const { reserva, cambiar, hoy, habitacionesPara, alElegirNoches } = propiedades;
  const { lugar: antes, numero, huesped, habitacion } = reserva;
  const { enviando, error, cerrar, olvidarError } = cambiar;
  const elegido = useLoElegido(propiedades);
  const { escrito, pedido, cotizacion, fallo } = elegido;
  const { habitaciones, ayuda } = habitacionesPara(pedido ?? antes, escrito.habitacionId);
  const terminal = error !== null && noTieneArreglo(error);
  const nueva = habitaciones.find((h) => h.habitacionId === escrito.habitacionId);
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      bloqueado={enviando}
      titulo={`Cambiar la reserva ${numero}`}
      descripcion={`${huesped ?? 'Sin datos del huésped'} · Habitación ${habitacion} · ${textoEstadia(antes, hoy)}.`}
      acciones={
        <>
          <Boton variante="secundario" disabled={enviando} onClick={cerrar}>
            {terminal ? 'Cerrar' : 'Volver'}
          </Boton>
          {pedido && cotizacion && seGuarda(fallo, error) ? (
            <Guardar
              {...{ cambiar, cotizacion }}
              alGuardar={() =>
                void cambiar.guardar(pedido, nueva?.numero ?? habitacion, cotizacion)
              }
            />
          ) : null}
        </>
      }
    >
      {terminal ? null : (
        <CamposCambio
          {...{ escrito, antes, hoy, habitaciones, ayuda }}
          bloqueado={enviando}
          alCambiar={(cambio) => {
            olvidarError();
            const nuevo = { ...escrito, ...cambio };
            elegido.setEscrito(nuevo);
            alElegirNoches(lugarPedido(nuevo, antes, hoy) ?? antes);
          }}
        />
      )}
      <ComoQueda {...{ elegido, reserva, error, hoy }} />
    </Dialogo>
  );
}

/** Qué pasa con lo que se eligió: por qué no se puede, o cómo queda el total. */
function ComoQueda({
  elegido: { escrito, pedido, respuesta, cotizacion, fallo, reintentar },
  reserva: { lugar: antes },
  error,
  hoy,
}: {
  readonly elegido: ReturnType<typeof useLoElegido>;
  readonly error: ErrorCambio | null;
} & Pick<PropiedadesDialogoCambiar, 'reserva' | 'hoy'>) {
  const empezada = yaEmpezo(antes, hoy);
  const terminal = error !== null && noTieneArreglo(error);
  return (
    <>
      {fallo ? (
        <FalloCambio
          key={fallo}
          {...{ error: fallo, empezada }}
          alGuardar={error !== null}
          alReintentar={reintentar}
        />
      ) : null}
      {cotizacion && !terminal && fallo !== 'pide-contrasena' ? (
        <TotalDelCambio
          {...{ cotizacion, empezada, hoy }}
          conFechas={otrasFechas(escrito, antes)}
          yaSeDijo={error !== null}
        />
      ) : null}
      {terminal ? null : (
        <p role="status" className="text-texto-suave empty:sr-only">
          {textoEspera(pedido !== null, respuesta !== null)}
        </p>
      )}
    </>
  );
}

function textoEspera(hayPedido: boolean, hayRespuesta: boolean): string {
  if (!hayPedido) return 'Al cambiar algo te decimos cómo queda el total.';
  return hayRespuesta ? '' : 'Mirando si se puede…';
}

/** Sin nada en contra, o si volver a mandarlo puede servir. */
const seGuarda = (fallo: ErrorCambio | null, alGuardar: ErrorCambio | null): boolean =>
  !fallo ||
  (alGuardar !== null &&
    (esDudoso(alGuardar) || alGuardar === 'precio-cambio' || alGuardar === 'muy-seguido'));

/** El total cambia bajo el dedo: un toque que ya iba en camino no confirma el nuevo. */
const TOQUE_EN_CAMINO_MS = 500;

function Guardar({
  cambiar: { enviando, error },
  cotizacion,
  alGuardar,
}: {
  readonly cambiar: ReturnType<typeof useCambiar>;
  readonly cotizacion: CotizacionDeCambio;
  readonly alGuardar: () => void;
}) {
  const deliberado = useToqueDeliberado(cotizacion.total.aTexto(), TOQUE_EN_CAMINO_MS);
  const texto = error && esDudoso(error) ? 'Reintentar' : 'Guardar el cambio';
  return (
    <Boton
      cargando={enviando}
      onClick={() => {
        deliberado(alGuardar);
      }}
    >
      {enviando ? 'Guardando…' : texto}
    </Boton>
  );
}
