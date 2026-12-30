import { useEffect, useRef, useState } from 'react';

import { alEnviar, alFallar, type Intento } from '@/compartido/dominio/intento';
import { useEnMemoria } from '@/funcionalidades/reservas';

import type { Cierre, ErrorCierre } from '../dominio/cierre';
import type { PedidoDeCierre } from '../dominio/marcas';
import { useServicioCierre } from './contexto-cierre';
import { usePonerCierre } from './use-cierre';

export interface Hecho {
  readonly pedido: PedidoDeCierre;
  readonly quedo: Cierre;
}
interface Envio {
  readonly intento: Intento<PedidoDeCierre, ErrorCierre> | null;
  readonly hecho: Hecho | null;
}
const NADA: Envio = { intento: null, hecho: null };
const enCamino = ({ intento }: Envio) => intento !== null && intento.error === null;
const sinSaber = ({ intento }: Envio) => intento !== null && intento.dudaDesde !== null;

/** Lo mandado, que irse de la pantalla no resuelve: al volver sigue en camino o en duda. Lo que ya se dijo no se repite. */
function useEnvio(sedeId: string) {
  const [envio, cambiar] = useEnMemoria<Envio>(`cierre-dia-envio/${sedeId}`, () => NADA, Infinity);
  useEffect(
    () => () => {
      cambiar((previo) => (enCamino(previo) || sinSaber(previo) ? previo : NADA));
    },
    [cambiar],
  );
  return [envio, cambiar] as const;
}

/**
 * Confirmar y cerrar. El pedido se congela al abrir la pregunta: lo que se confirma es lo que se mandó, y reintentar manda
 * exactamente lo mismo, que la API no hace dos veces.
 */
export function useCerrar(sedeId: string, alCerrar: () => void, releer: () => void) {
  const servicio = useServicioCierre();
  const poner = usePonerCierre(sedeId);
  const [pregunta, setPregunta] = useState<PedidoDeCierre | null>(null);
  const [envio, cambiar] = useEnvio(sedeId);
  const enCurso = useRef(false);
  const { intento, hecho } = envio;
  const enDuda = sinSaber(envio);
  const enviando = enCamino(envio);

  const enviar = async () => {
    if (!pregunta || enviando || enCurso.current) return;
    enCurso.current = true;
    const enviado = alEnviar(intento, pregunta);
    cambiar(() => ({ intento: enviado, hecho: null }));
    const r = await servicio.cerrar(pregunta);
    enCurso.current = false;
    if (r.ok) {
      await poner(r.valor);
      alCerrar();
      cambiar(() => ({ intento: null, hecho: { pedido: pregunta, quedo: r.valor } }));
      setPregunta(null);
      return;
    }
    const fallido = alFallar(enviado, r.error, Date.now());
    cambiar(() => ({ intento: fallido, hecho: null }));
    if (fallido.dudaDesde !== null || r.error === 'muy-seguido') return;
    setPregunta(null);
    releer();
  };

  /** Lo que ya se sabe cómo terminó deja de estar a la vista. */
  const olvidarLoSabido = () => {
    if (!enDuda && !enviando) cambiar(() => NADA);
  };
  return {
    ...{ pregunta, hecho, enDuda, enviando },
    error: intento?.error ?? null,
    /** Lo que se mandó y todavía no se sabe si quedó. */
    enEspera: enviando || enDuda ? (intento?.pedido ?? null) : null,
    /** Con una duda, lo único que se puede volver a mandar es lo mismo. */
    preguntar: (pedido: PedidoDeCierre) => {
      setPregunta(enDuda && intento ? intento.pedido : pedido);
      olvidarLoSabido();
    },
    volver: () => {
      setPregunta(null);
      olvidarLoSabido();
    },
    enviar: () => void enviar(),
  };
}
export type Cerrar = ReturnType<typeof useCerrar>;
