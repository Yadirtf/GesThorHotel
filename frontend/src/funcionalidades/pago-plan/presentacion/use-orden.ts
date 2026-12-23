import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { ServicioPago } from '../aplicacion/puertos/servicio-pago';
import { esPasajero, siguienteConsulta, situacionDe } from '../dominio/orden';
import { useServicioPago } from './contexto-pago';

type Respuesta = Awaited<ReturnType<ServicioPago['ver']>>;
interface Vista {
  readonly respuesta: Respuesta;
  /** La última consulta falló: se sigue viendo la anterior. */
  readonly atrasada: boolean;
}

/** La orden al día: mientras un pago se confirma, le pregunta sola al servidor; el resto del tiempo no. */
export function useOrden(ordenId: string, transaccion: string | undefined) {
  const consultas = useQueryClient();
  const consultar = useConsulta(ordenId, transaccion);
  const [desde, setDesde] = useState(() => Date.now());
  const llave = ['pago-plan', ordenId, transaccion ?? null];
  const { data, isFetching, refetch, dataUpdatedAt } = useQuery({
    queryKey: llave,
    queryFn: async (): Promise<Vista> => {
      const respuesta = await consultar();
      const antes = consultas.getQueryData<Vista>(llave);
      return !respuesta.ok && esPasajero(respuesta.error) && antes?.respuesta.ok
        ? { respuesta: antes.respuesta, atrasada: true }
        : { respuesta, atrasada: false };
    },
    gcTime: 0,
    refetchInterval: ({ state }) => {
      const ultima = state.data?.respuesta;
      const espera = ultima?.ok && situacionDe(ultima.valor, transaccion) === 'confirmando';
      return espera ? siguienteConsulta(Date.now() - desde) : false;
    },
  });
  const pago = usePagar(ordenId, () => consultas.invalidateQueries({ queryKey: llave }));
  const respuesta = data?.respuesta;
  return {
    ...pago,
    respuesta,
    situacion: respuesta?.ok ? situacionDe(respuesta.valor, transaccion) : null,
    atrasada: data?.atrasada === true,
    consultando: isFetching,
    /** Lleva más de un minuto sin respuesta. */
    tarda: dataUpdatedAt - desde >= 60_000,
    /** Dejó de preguntar sola. */
    pausada: siguienteConsulta(dataUpdatedAt - desde) === false,
    revisar: () => {
      setDesde(Date.now());
      void refetch();
    },
  };
}
export type OrdenViva = ReturnType<typeof useOrden>;

function useConsulta(ordenId: string, transaccion: string | undefined) {
  const { ver, confirmar } = useServicioPago();
  return async (): Promise<Respuesta> => {
    if (transaccion !== undefined) return confirmar(ordenId, transaccion);
    const orden = await ver(ordenId);
    const espera = orden.ok && situacionDe(orden.valor, undefined) === 'confirmando';
    return espera ? confirmar(ordenId, undefined) : orden;
  };
}

function usePagar(ordenId: string, alDia: () => Promise<void>) {
  const { irAPagar } = useServicioPago();
  const { mutate, reset, data, isPending } = useMutation({
    mutationFn: () => irAPagar(ordenId),
    networkMode: 'always',
    onSuccess: async (r) => {
      // Otra pestaña ya está pagando o ya pagó: se muestra cómo va.
      if (!r.ok && (r.error === 'en-proceso' || r.error === 'ya-cerrada')) await alDia();
    },
  });
  useEffect(() => {
    // Volvió atrás desde Wompi y el navegador mostró la página como estaba: el botón debe servir otra vez.
    const alVolver = (evento: PageTransitionEvent) => {
      if (evento.persisted) reset();
    };
    globalThis.addEventListener('pageshow', alVolver);
    return () => {
      globalThis.removeEventListener('pageshow', alVolver);
    };
  }, [reset]);
  return {
    pagar: () => {
      mutate();
    },
    /** Sigue así hasta que carga Wompi: con internet lento, tocar otra vez no ayuda. */
    saliendo: isPending || data?.ok === true,
    errorAlPagar: data && !data.ok ? data.error : null,
  };
}
