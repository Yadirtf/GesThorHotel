import type { Fecha } from '@gesthor/dominio';
import { useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { useNumeroBuscado } from '@/funcionalidades/huespedes';

import { type Envio, nuevoEnvio } from '../dominio/bandeja';
import {
  type Borrador,
  borradorVacio,
  type ErroresBorrador,
  pedidoDe,
  validarBorrador,
} from '../dominio/borrador';
import { conPlan, elegir, ofrecibles, planPerdido } from '../dominio/cotizacion';
import { hoyEnElHotel, leerEstadia, validarFechas } from '../dominio/estadia';
import { queFaltaDelTipo } from './textos-precio';
import { useBandeja } from './use-bandeja';
import { useEnMemoria } from './use-en-memoria';
import { usePrecioDicho } from './use-precio-dicho';
import { useCotizacion } from './use-cotizacion';

const MINUTOS_BORRADOR = 15;
const nuevo = (): Borrador => borradorVacio(crypto.randomUUID(), hoyEnElHotel());

export const useBorrador = (sedeId: string) =>
  useEnMemoria(`borrador-reserva/${sedeId}`, nuevo, MINUTOS_BORRADOR);

/** Si ya se había empezado: con lo que viene puesto no hay nada que retomar. */
export function empezado({
  huesped,
  sinDatos,
  tipoId,
  plan,
  rechazo,
  ...resto
}: Borrador): boolean {
  const vacio = borradorVacio(resto.reservaId, hoyEnElHotel());
  return (
    !rechazo &&
    (huesped !== null ||
      sinDatos ||
      tipoId !== null ||
      plan !== null ||
      resto.entrada !== vacio.entrada ||
      resto.salida !== vacio.salida ||
      resto.personas !== vacio.personas)
  );
}

/** Hay algo de antes que avisar. Las fechas y el tipo no, si los puso el hueco que se tocó (#85). */
const vieneDeAntes = (b: Borrador): boolean =>
  empezado(b) && (!b.habitacion || b.huesped !== null || b.sinDatos || b.plan !== null);

/** Empezar de nuevo, sin perder el hueco que se tocó en el calendario. */
function desdeCero({ habitacion, tipoId, entrada, salida }: Borrador): Borrador {
  return habitacion ? { ...nuevo(), habitacion, tipoId, entrada, salida } : nuevo();
}

/** Lo que se le puede ofrecer con lo que va escrito, y lo elegido con su precio en el plan que lleve. */
function useCotizado(sedeId: string, borrador: Borrador) {
  // Hasta que la API diga qué día es en el hotel, el de Colombia.
  const [hoyLocal] = useState(hoyEnElHotel);
  const cotizacion = useCotizacion(sedeId, leerEstadia(borrador, hoyLocal), borrador.personas);
  const { respuesta } = cotizacion;
  const hoy: Fecha = respuesta?.ok ? respuesta.valor.hoy : hoyLocal;
  const habitacion = respuesta?.ok ? elegir(ofrecibles(respuesta.valor), borrador.tipoId) : null;
  const elegido = habitacion && conPlan(habitacion, borrador.plan);
  const { cambio: cambioPrecio, yaSeDijo } = usePrecioDicho(borrador, elegido);
  return {
    hoy,
    habitacion,
    elegido,
    sinPlan: respuesta?.ok === true && planPerdido(respuesta.valor, borrador.plan) !== null,
    faltaTipo: queFaltaDelTipo(respuesta),
    cotizacion,
    cambioPrecio,
    yaSeDijo,
  };
}

/** Lo que se llena para reservar. Cambiar de pantalla no lo borra; al crearla sigue en la bandeja. */
export function useNuevaReserva(sedeId: string, alCrear: () => void) {
  const refPantalla = useRef<HTMLDivElement>(null);
  const [borrador, cambiarBorrador] = useBorrador(sedeId);
  const [retomado, setRetomado] = useState(() => vieneDeAntes(borrador));
  const [intentada, setIntentada] = useState(false);
  const [fechasRevisadas, setFechasRevisadas] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const { agregar } = useBandeja(sedeId);
  const buscado = useNumeroBuscado();
  const cotizado = useCotizado(sedeId, borrador);
  const { faltaTipo, ...visto } = cotizado;
  const { sinPlan, hoy, habitacion, elegido, cotizacion, cambioPrecio } = visto;
  const errores: ErroresBorrador = intentada
    ? validarBorrador(borrador, { hoy, habitacion, sinPlan, faltaTipo, registrando })
    : fechasRevisadas
      ? validarFechas(borrador, hoy)
      : {};
  const cambiar = (cambio: Partial<Borrador>) => {
    setIntentada(false);
    if ('entrada' in cambio || 'salida' in cambio) setFechasRevisadas(false);
    cambiarBorrador((previo) => ({ ...previo, ...cambio }));
  };
  const vaciar = () => {
    buscado.poner('');
    cambiarBorrador(desdeCero);
    setIntentada(false);
    setFechasRevisadas(false);
    setRetomado(false);
  };
  return {
    refPantalla,
    borrador,
    retomado,
    errores,
    ...visto,
    registrando,
    cambiar,
    vaciar,
    setRegistrando,
    revisarFechas: () => {
      setFechasRevisadas(true);
    },
    crear: () => {
      // Aún no se sabe el precio: no hay qué confirmar.
      if (!cotizacion.respuesta && leerEstadia(borrador, hoy)) return;
      const pedido = pedidoDe(borrador, elegido, hoy);
      if (!pedido || !elegido || cambioPrecio) {
        setIntentada(true);
        enfocarPrimerError(refPantalla.current);
        return;
      }
      agregar(nuevoEnvio(pedido, borrador, elegido.nombre));
      cambiarBorrador(nuevo);
      alCrear();
    },
  };
}

/** Volver a una que no quedó, con todo lo que se había llenado y por qué no quedó. */
export function useRetomar(sedeId: string) {
  const [actual, cambiarBorrador] = useBorrador(sedeId);
  const { quitar } = useBandeja(sedeId);
  const retomar = ({ borrador, pedido, tipo, estado }: Envio) => {
    if (estado.fase !== 'rechazada') return;
    const sinHuesped = estado.rechazo === 'huesped-no-disponible';
    cambiarBorrador(() => ({
      ...borrador,
      tipoId: pedido.tipoId,
      habitacion: estado.rechazo === 'habitacion-ocupada' ? null : borrador.habitacion,
      huesped: sinHuesped ? null : borrador.huesped,
      rechazo: { motivo: estado.rechazo, tipo, total: pedido.totalVisto },
    }));
    quitar(pedido.reservaId);
  };
  /** Hay otra a medio llenar: retomar esta la borraría. */
  return { retomar, hayOtra: empezado({ ...actual, rechazo: null }) };
}
