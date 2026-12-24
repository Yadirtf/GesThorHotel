import type { Fecha } from '@gesthor/dominio';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { ErrorApartar, PedidoApartar } from '../../dominio/apartadas';
import {
  ajustarApartadas,
  type BorradorApartar,
  borradorApartar,
  desdeGrupo,
  type ErroresApartar,
  faltantes,
  pedidoApartar,
  validarApartar,
  validarFechasApartar,
  validarFechasYPlazo,
} from '../../dominio/borrador-apartar';
import type { BorradorGrupo } from '../../dominio/borrador-grupo';
import { hoyEnElHotel, leerEstadia } from '../../dominio/estadia';
import { PERSONAS_BASE } from '../../dominio/lineas-grupo';
import { companiaRechazada } from '../../dominio/responsable-grupo';
import { useServicioReservas } from '../contexto-reservas';
import type { GrupoExistente } from '../grupos/use-borrador-grupo';
import { sigueEnDuda } from '../grupos/use-vender-grupo';
import { useCotizacion } from '../use-cotizacion';
import { useEnMemoria } from '../use-en-memoria';

const MINUTOS_BORRADOR = 15;

/** Lo que se acaba de apartar, para decirlo en el grupo. */
export const useRecienApartadas = (sedeId: string) =>
  useEnMemoria<string | null>(`recien-apartadas/${sedeId}`, () => null, 5);

/** Mandar el pedido, y qué contestó la API. */
function useEnvio(alResponder: (error: ErrorApartar | null, pedido: PedidoApartar) => void) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{
    readonly causa: ErrorApartar;
    readonly vez: number;
  } | null>(null);
  return {
    ...{ enviando, error },
    olvidarError: () => {
      setError(null);
    },
    enviar: async (pedido: PedidoApartar) => {
      setEnviando(true);
      const r = await servicio.apartar(pedido);
      setEnviando(false);
      // Quedaran o no, lo que hay libre ya no es lo que se veía.
      void consultas.invalidateQueries({ queryKey: ['reservas'] });
      setError((previo) => (r.ok ? null : { causa: r.error, vez: (previo?.vez ?? 0) + 1 }));
      alResponder(r.ok ? null : r.error, pedido);
    },
  };
}

export function useEscritoApartar(sedeId: string, existente: GrupoExistente | null, hoy: Fecha) {
  const nuevo = () => borradorApartar(() => crypto.randomUUID(), hoy, existente);
  const clave = `borrador-apartar/${sedeId}/${existente?.grupoId ?? 'nuevo'}`;
  return [...useEnMemoria(clave, nuevo, MINUTOS_BORRADOR), nuevo] as const;
}

/** Ya eligió qué reservar y luego supo que no confirman: no se le pregunta otra vez. */
export function useLlevarAApartar(sedeId: string, existente: GrupoExistente | null) {
  const [, cambiarBorrador] = useEscritoApartar(sedeId, existente, hoyEnElHotel());
  return (escrito: BorradorGrupo) => {
    cambiarBorrador((previo) => desdeGrupo(previo, escrito));
  };
}

/** Lo escrito, qué hay libre en esas fechas y qué errores ya toca mostrar. */
function useLlenado(sedeId: string, existente: GrupoExistente | null) {
  const [hoyLocal] = useState(hoyEnElHotel);
  const [borrador, cambiarBorrador, nuevo] = useEscritoApartar(sedeId, existente, hoyLocal);
  const [revisar, setRevisar] = useState<'nada' | 'fechas' | 'todo'>('nada');
  const [registrando, setRegistrando] = useState(false);

  const sinFechas = Object.keys(validarFechasApartar(borrador, hoyLocal)).length > 0;
  const estadia = sinFechas ? null : leerEstadia(borrador, hoyLocal);
  const consulta = useCotizacion(sedeId, estadia, PERSONAS_BASE);
  const cotizacion = consulta.respuesta?.ok ? consulta.respuesta.valor : null;
  const hoy = cotizacion?.hoy ?? hoyLocal;
  const contexto = { hoy, cotizacion, registrando, agregando: existente !== null };
  const errores: ErroresApartar =
    revisar === 'todo'
      ? validarApartar(borrador, contexto)
      : revisar === 'fechas'
        ? validarFechasYPlazo(borrador, hoy)
        : {};
  return {
    ...{ borrador, cambiarBorrador, setRevisar, registrando, setRegistrando },
    ...{ estadia, consulta, cotizacion, hoy, errores },
    pedido: () => pedidoApartar(borrador, contexto),
    vaciar: () => {
      setRevisar('nada');
      cambiarBorrador(nuevo);
    },
  };
}

/** Guardar habitaciones para un grupo, nuevo o que ya existe, sin venderlas todavía (#93). */
export function useApartar(
  sedeId: string,
  existente: GrupoExistente | null,
  alQuedar: (grupoId: string) => void,
) {
  const refPantalla = useRef<HTMLDivElement>(null);
  const {
    cambiarBorrador,
    setRevisar,
    vaciar,
    pedido: pedidoListo,
    ...llenado
  } = useLlenado(sedeId, existente);
  const { borrador, cotizacion } = llenado;
  const [, anunciar] = useRecienApartadas(sedeId);
  const faltan = faltantes(borrador, cotizacion);
  const envio = useEnvio((error, pedido) => {
    if (error) {
      cambiarBorrador((previo) => ({
        ...previo,
        ...(companiaRechazada(error) ? { compania: null } : {}),
        enDuda: sigueEnDuda(error, previo.enDuda !== null) ? pedido : null,
      }));
      return;
    }
    anunciar(() => pedido.bloqueoId);
    vaciar();
    alQuedar(pedido.grupoId);
  });
  const cambiar = (cambio: Partial<BorradorApartar>) => {
    envio.olvidarError();
    setRevisar('nada');
    cambiarBorrador((previo) => ({ ...previo, ...cambio }));
  };
  return {
    ...llenado,
    ...{ refPantalla, envio, faltan, cambiar },
    ajustar: () => {
      cambiar({ cuantas: ajustarApartadas(borrador, faltan) });
    },
    vaciar: () => {
      envio.olvidarError();
      vaciar();
    },
    revisarFechas: () => {
      setRevisar((previo) => (previo === 'todo' ? previo : 'fechas'));
    },
    apartar: () => {
      if (envio.enviando) return;
      const pedido = pedidoListo();
      if (pedido) return void envio.enviar(pedido);
      setRevisar('todo');
      enfocarPrimerError(refPantalla.current);
    },
    /** Lo mismo, tal cual: la API devuelve lo que ya quedó o lo aparta ahora. */
    repetir: () => {
      if (borrador.enDuda && !envio.enviando) void envio.enviar(borrador.enDuda);
    },
  };
}
export type PorApartar = ReturnType<typeof useApartar>;
