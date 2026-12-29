import type { Fecha } from '@gesthor/dominio';
import { useEffect, useMemo, useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { useNumeroBuscado } from '@/funcionalidades/huespedes';

import { conConvenio } from '../../dominio/borrador';
import { conPlan, planPerdido } from '../../dominio/cotizacion';
import { nocheEnElHotel } from '../../dominio/estadia';
import type { Reserva } from '../../dominio/reserva';
import {
  comoBorrador,
  type EnvioSinReserva,
  envioDe,
  porTipo,
  type Recibido,
  recibidoVacio,
  trasRechazo,
  validarRecibido,
  yaEmpezado,
} from '../../dominio/sin-reserva';
import { useCotizacion } from '../use-cotizacion';
import { useEnMemoria } from '../use-en-memoria';
import { usePrecioDicho } from '../use-precio-dicho';
import { useEnviarRecibir } from './use-enviar-recibir';
import { CADA_MS, useParaHoy } from './use-para-hoy';

const MINUTOS_BORRADOR = 15;
const nuevoId = () => crypto.randomUUID();
const nuevo = () => recibidoVacio(nuevoId(), nuevoId());

export const useRecibido = (sedeId: string) =>
  useEnMemoria(`recibir-sin-reserva/${sedeId}`, nuevo, MINUTOS_BORRADOR);

/** La noche en curso. A las cinco cambia aunque la pantalla siga abierta. */
function useNoche() {
  const [noche, setNoche] = useState(nocheEnElHotel);
  const [alEntrar] = useState(noche);
  const mirar = () => {
    setNoche(nocheEnElHotel());
  };
  useEffect(() => {
    const reloj = window.setInterval(mirar, CADA_MS);
    return () => {
      window.clearInterval(reloj);
    };
  }, []);
  return { noche, amanecio: noche !== alEntrar, mirar };
}

/** Lo último que hubo, mientras llega lo que se acaba de pedir. */
function useUltimo<T>(valor: T | null): T | null {
  const [ultimo, setUltimo] = useState(valor);
  if (valor !== null && valor !== ultimo) setUltimo(valor);
  return valor ?? ultimo;
}

/** Lo que hay para entregar, lo elegido y cuánto vale. */
function useLoQueHay(sedeId: string, escrito: Recibido, noche: Fecha) {
  const { entrada, salida } = comoBorrador(escrito, noche);
  const estadia = { entrada: noche, salida: salida as Fecha };
  const { personas, compania } = escrito;
  const cotizacion = useCotizacion(sedeId, estadia, personas, compania?.companiaId ?? null);
  const paraHoy = useParaHoy(sedeId, estadia, personas);
  const cotizada = cotizacion.respuesta?.ok ? cotizacion.respuesta.valor : null;
  const recibido = conConvenio(escrito, cotizada?.planes ?? []);
  const { habitaciones } = paraHoy;
  const tipos = useMemo(
    () => cotizada && habitaciones && porTipo(cotizada, habitaciones),
    [cotizada, habitaciones],
  );
  const suTipo = tipos?.find(({ tipo }) => tipo.tipoId === escrito.tipoId) ?? null;
  const elegida =
    suTipo?.habitaciones.find((h) => h.habitacionId === escrito.habitacion?.habitacionId) ?? null;
  const normal = elegida && suTipo ? suTipo.tipo : null;
  const conPrecio = normal && conPlan(normal, recibido.plan);
  const borrador = comoBorrador(recibido, noche);
  const { cambio: cambioPrecio, yaSeDijo } = usePrecioDicho(borrador, conPrecio);
  return {
    ...{ entrada, salida, recibido, cotizacion, cotizada, paraHoy, tipos, elegida, normal },
    ...{ conPrecio, cambioPrecio, yaSeDijo },
    /** Cambió algo y todavía no se sabe qué hay ni cuánto vale. */
    calculando: !tipos && !paraHoy.error && cotizacion.respuesta?.ok !== false,
    ultimosTipos: useUltimo(tipos),
    ultimaCotizada: useUltimo(cotizada),
    /** La que se había tocado ya no se puede: la tomaron, o no caben o no está libre tantas noches. */
    perdida: tipos && !elegida ? (escrito.habitacion?.numero ?? null) : null,
    sinPlan: cotizada !== null && planPerdido(cotizada, recibido.plan) !== null,
  };
}

/** Lo que está a medias y hay que terminar o dejar antes de entregar la llave. */
function useAMedias() {
  const [registrando, setRegistrando] = useState(false);
  const [eligiendoEmpresa, setEligiendoEmpresa] = useState(false);
  const [faltaPermiso, setFaltaPermiso] = useState(false);
  return {
    aMedias: { registrando, eligiendoEmpresa, faltaPermiso },
    alAMedias: { setRegistrando, setEligiendoEmpresa, setFaltaPermiso },
  };
}

/** Si mientras llegaba la respuesta se empezó otro, no se le toca. */
const siEs =
  ({ pedido }: EnvioSinReserva, como: (previo: Recibido) => Recibido) =>
  (previo: Recibido): Recibido =>
    previo.llegadaId === pedido.llegadaId ? como(previo) : previo;

/** Recibir a quien llega sin reserva (#103): venderle la habitación y hacer su check-in en un paso. */
export function useRecibir(sedeId: string, alRecibir: (reserva: Reserva) => void) {
  const refPantalla = useRef<HTMLDivElement>(null);
  const [escrito, cambiarEscrito] = useRecibido(sedeId);
  const [retomado, setRetomado] = useState(() => yaEmpezado(escrito));
  const [intentado, setIntentado] = useState(false);
  const buscado = useNumeroBuscado();
  const { noche, amanecio, mirar } = useNoche();
  const { aMedias, alAMedias } = useAMedias();
  const hay = useLoQueHay(sedeId, escrito, noche);
  const { recibido, elegida, conPrecio, cambioPrecio, sinPlan, cotizacion, paraHoy } = hay;
  const releer = async () => {
    cotizacion.reintentar();
    await paraHoy.releer();
  };
  const envio = useEnviarRecibir(sedeId, {
    alQuedar: (que) => {
      cambiarEscrito(siEs(que, nuevo));
    },
    alRecibir,
    alRechazar: (que, error) => {
      cambiarEscrito(siEs(que, (previo) => trasRechazo(previo, error, nuevoId)));
      mirar();
      void releer();
    },
  });
  const falta = validarRecibido(recibido, {
    ...{ elegida, sinPlan, ...aMedias },
    hayLibres: hay.tipos && hay.tipos.length > 0,
  });
  const cambiar = (cambio: Partial<Recibido>) => {
    setIntentado(false);
    envio.olvidar();
    cambiarEscrito((previo) => ({ ...previo, ...cambio }));
  };
  const recibir = () => {
    if (hay.calculando) return;
    if (Object.keys(falta).length > 0 || !elegida || !conPrecio || cambioPrecio) {
      setIntentado(true);
      envio.olvidar();
      enfocarPrimerError(refPantalla.current);
      return;
    }
    envio.enviar(envioDe(recibido, noche, elegida, conPrecio.total));
  };
  return {
    ...{ refPantalla, noche, amanecio, retomado, ...hay, ...aMedias, ...alAMedias, cambiar },
    ...{ releer, envio, errores: intentado ? falta : {} },
    recibir,
    /** Otro huésped. Con un envío en camino no: se perdería de vista lo que quizá quedó. */
    vaciar: () => {
      if (envio.enviando) return;
      envio.descartar();
      buscado.poner('');
      cambiarEscrito(nuevo);
      setIntentado(false);
      setRetomado(false);
      envio.olvidar();
      alAMedias.setEligiendoEmpresa(false);
    },
  };
}
export type Recibir = ReturnType<typeof useRecibir>;

/** Deja puesta la habitación que se tocó en el calendario; lo que ya se había llenado sigue. */
export function useRecibirEn(sedeId: string) {
  const [, cambiar] = useRecibido(sedeId);
  return ({
    habitacion,
    tipo: { tipoId, capacidad },
  }: {
    readonly habitacion: NonNullable<Recibido['habitacion']>;
    readonly tipo: { readonly tipoId: string; readonly capacidad: number };
  }) => {
    cambiar((previo) => ({
      ...{ ...previo, habitacion, tipoId, delCalendario: true },
      personas: Math.min(previo.personas, capacidad),
    }));
  };
}
