import type { Fecha } from '@gesthor/dominio';
import { type PointerEvent, type RefObject, useState } from 'react';

import { seCambia, yaEmpezo } from '@/funcionalidades/reservas';

import { type Agarre, agarreEn, nochesAlMover } from '../dominio/arrastre';
import type { Calendario, HabitacionCalendario } from '../dominio/calendario';
import type { FilaCuadricula } from '../dominio/cuadricula';
import { type MotivoNoCabe, porQueNo, porQueNoPasa } from '../dominio/posibles';
import { diasDe } from '../dominio/ventana';
import type { EstadiaAbierta } from './hoja-estadia';
import { anchoDelDia, habitacionEn, techoDe } from './medir-cuadricula';
import { lugarDe } from './use-foco-cuadricula';
import { usePuntero } from './use-puntero';

/** Dónde quedaría si se suelta ahora. */
export interface Destino {
  readonly habitacion: HabitacionCalendario;
  readonly entrada: Fecha;
  readonly salida: Fecha;
}
export interface EnElAire extends EstadiaAbierta {
  readonly destino: Destino;
  /** Ya está adentro: pasa hoy a otra habitación y sus fechas no cambian (#103). */
  readonly pasa: boolean;
  /** null: ahí se puede. */
  readonly motivo: MotivoNoCabe | null;
}
export type AlSoltar = (tomada: EstadiaAbierta, destino: Destino) => Promise<void>;

interface Tomada extends EstadiaAbierta {
  readonly agarre: Agarre;
  readonly anchoDia: number;
}

const mismoLugar = (a: Destino, b: Destino): boolean =>
  a.habitacion.habitacionId === b.habitacion.habitacionId &&
  a.entrada === b.entrada &&
  a.salida === b.salida;

type Llevado = EnElAire | 'afuera' | null;

function tomarDe(
  evento: PointerEvent<HTMLElement>,
  { desde, hasta, hoy }: Calendario,
  filas: readonly FilaCuadricula[],
): Tomada | null {
  const lugar = lugarDe(evento.target);
  const fila = lugar && filas[lugar.fila];
  const celda = lugar && fila?.celdas[lugar.celda];
  const barra = (evento.target as Element).closest('[data-lugar]')?.getBoundingClientRect();
  if (!fila || celda?.tipo !== 'estadia' || !barra || !seCambia(celda.estadia, hoy)) return null;
  const { habitacion } = fila;
  const { habitacionId } = habitacion;
  return {
    ...{ estadia: celda.estadia, habitacion },
    agarre: agarreEn(evento.clientX - barra.left, barra.width, {
      // Si ya empezó, el día en que llegó no se cambia: ese borde es parte del centro.
      vieneDeAntes: celda.vieneDeAntes || yaEmpezo(celda.estadia, hoy),
      sigueDespues: celda.sigueDespues,
    }),
    anchoDia: anchoDelDia(evento.currentTarget, habitacionId, diasDe(desde, hasta).length),
  };
}

/** Dónde queda al llevarla hasta ahí. Sin cambio de lugar devuelve lo mismo: el puntero avisa cientos de veces por segundo. */
function llevada(
  { estadia, habitacion, agarre, anchoDia }: Tomada,
  dx: number,
  debajo: string | null,
  calendario: Calendario,
  previo: Llevado,
): Llevado {
  const { hoy, habitaciones } = calendario;
  const nueva = habitaciones.find((h) => h.habitacionId === debajo);
  // Sobre un título, la barra de arriba o fuera de la cuadrícula: soltar ahí no cambia nada.
  if (!nueva) return 'afuera';
  // El día cambia al cruzar la mitad del siguiente.
  const noches = nochesAlMover(estadia, agarre, Math.round(dx / anchoDia), hoy);
  const empezo = yaEmpezo(estadia, hoy);
  const pasa = empezo && nueva.habitacionId !== habitacion.habitacionId;
  const noPasa = pasa ? porQueNoPasa(calendario, estadia, nueva) : null;
  // Las noches que ya durmió se quedan donde las durmió.
  const conQueda = pasa && noPasa !== 'sale-hoy' && noPasa !== 'sin-check-in';
  const destino = { habitacion: nueva, ...noches, ...(conQueda && { entrada: hoy }) };
  if (previo && previo !== 'afuera' && mismoLugar(previo.destino, destino)) return previo;
  const soloSeAlarga = agarre !== 'salida' && empezo;
  const enLaSuya = () =>
    soloSeAlarga ? 'ya-empezo' : porQueNo(calendario, estadia, nueva, noches);
  return { estadia, habitacion, destino, pasa, motivo: pasa ? noPasa : enLaSuya() };
}

/** Llevar una reserva a otra habitación o a otros días sin abrir nada (#85). */
export function useArrastrar(
  referencia: RefObject<HTMLElement | null>,
  calendario: Calendario,
  filas: readonly FilaCuadricula[],
  alSoltar: AlSoltar,
) {
  const [enElAire, setEnElAire] = useState<Llevado>(null);
  const [guardando, setGuardando] = useState(false);

  const tomar = (evento: PointerEvent<HTMLElement>) =>
    guardando ? null : tomarDe(evento, calendario, filas);
  const llevar = (tomada: Tomada, { dx, y }: { readonly dx: number; readonly y: number }) => {
    const { agarre, habitacion, anchoDia } = tomada;
    const cuadricula = referencia.current;
    if (!cuadricula || anchoDia === 0) return;
    const debajo = agarre === 'entera' ? habitacionEn(cuadricula, y) : habitacion.habitacionId;
    setEnElAire((previo) => llevada(tomada, dx, debajo, calendario, previo));
  };
  const dejar = () => {
    setEnElAire(null);
  };
  const guardar = async ({ estadia, habitacion, destino }: EnElAire) => {
    setGuardando(true);
    await alSoltar({ estadia, habitacion }, destino);
    setGuardando(false);
    setEnElAire(null);
  };
  const soltar = () => {
    if (!enElAire || enElAire === 'afuera') {
      dejar();
      return;
    }
    const quieta = mismoLugar(
      { ...enElAire.estadia, habitacion: enElAire.habitacion },
      enElAire.destino,
    );
    if (quieta || enElAire.motivo) dejar();
    else void guardar(enElAire);
  };
  const techo = () => (referencia.current ? techoDe(referencia.current) : 0);
  return {
    ...usePuntero({ tomar, llevar, techo, soltar, dejar }),
    ...{ guardando, arrastrando: enElAire !== null },
    enElAire: enElAire === 'afuera' ? null : enElAire,
  };
}
