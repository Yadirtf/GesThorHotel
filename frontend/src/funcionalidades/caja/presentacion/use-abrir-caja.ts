import { useState } from 'react';

import { dineroDe } from '@/compartido/ui/dinero-escrito';

import type { ErrorCaja } from '../dominio/caja';
import { useServicioCaja } from './contexto-caja';
import { usePonerMiCaja, useRefrescarCaja } from './use-caja';

/** Abrir la caja propia. El id no cambia al reintentar: nunca quedan dos. */
export function useAbrirCaja() {
  const servicio = useServicioCaja();
  const refrescar = useRefrescarCaja();
  const poner = usePonerMiCaja();
  const [turnoId, setTurnoId] = useState(() => crypto.randomUUID());
  const [cifras, setCifras] = useState('');
  const [revisar, setRevisar] = useState(false);
  const [abriendo, setAbriendo] = useState(false);
  const [fallo, setFallo] = useState<ErrorCaja | null>(null);
  return {
    ...{ cifras, abriendo, fallo },
    cambiar: (nuevas: string) => {
      // Ya se mandó con la otra base.
      if (abriendo) return;
      setCifras(nuevas);
      setFallo(null);
    },
    error:
      revisar && cifras === ''
        ? 'Escribe con cuánto efectivo empiezas, o 0 si empiezas sin nada'
        : undefined,
    /** Señala lo que falta sin abrir nada. */
    marcar: () => {
      setRevisar(true);
    },
    /** true: ya hay una caja abierta. */
    abrir: async (): Promise<boolean> => {
      const base = dineroDe(cifras);
      setRevisar(true);
      if (!base) return false;
      setAbriendo(true);
      setFallo(null);
      const r = await servicio.abrir({ turnoId, base });
      if (r.ok) poner(r.valor);
      // Ese intento sí la abrió y ya se cerró: el siguiente es otra caja.
      else if (r.error === 'ya-cerrada') setTurnoId(crypto.randomUUID());
      // La abrió antes o en otro equipo: también sirve, y al releerla se ve con cuánto.
      if (!r.ok && r.error === 'ya-abierta') await refrescar();
      else void refrescar();
      setAbriendo(false);
      if (r.ok || r.error === 'ya-abierta') return true;
      setFallo(r.error);
      return false;
    },
  };
}
export type AbrirCaja = ReturnType<typeof useAbrirCaja>;
