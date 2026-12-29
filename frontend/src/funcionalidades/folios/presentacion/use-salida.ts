import { useState } from 'react';

import type { PedidoDeReabrir, PedidoDeSalida } from '../dominio/salida';
import { reabiertaEn, salioEn } from '../dominio/salida';
import { type PedidoDeSalirAntes, seQuitaronEn } from '../dominio/salir-antes';
import { useServicioFolios } from './contexto-folios';
import { useAnotar } from './use-anotar';
import type { Cuenta } from './use-cuenta';

/** El check-out de la reserva, irse antes y deshacerlo (#102). */
export function useSalida(cuenta: Cuenta) {
  const servicio = useServicioFolios();
  const salir = useAnotar<PedidoDeSalida>(cuenta, 'salir', servicio.salir, salioEn);
  // Un check-out que ya se vio en la cuenta no se repite: si después se deshizo, el siguiente es otro.
  const visto = cuenta.lectura?.folio?.cierre?.salidaId ?? null;
  const [ultimo, setUltimo] = useState(visto);
  if (visto !== null && visto !== ultimo) setUltimo(visto);
  return {
    salir,
    antes: useAnotar<PedidoDeSalirAntes>(cuenta, 'antes', servicio.salirAntes, seQuitaronEn),
    reabrir: useAnotar<PedidoDeReabrir>(cuenta, 'reabrir', servicio.reabrir, reabiertaEn),
    /** Sin preguntar: se puede deshacer. Lo que quedó sin saberse se repite con su id. */
    hacerSalida: (reservaId: string) => {
      const { intento } = salir;
      const pendiente = intento?.dudaDesde == null ? null : intento.pedido.movimientoId;
      const movimientoId =
        pendiente === null || pendiente === ultimo ? crypto.randomUUID() : pendiente;
      salir.enviar({ movimientoId, reservaId });
    },
  };
}
