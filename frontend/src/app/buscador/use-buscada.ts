import { useRouterState } from '@tanstack/react-router';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se eligió en el buscador. Nunca datos del huésped: el historial se queda en el equipo. */
    buscada?: {
      readonly que: 'reserva' | 'habitacion';
      readonly id: string;
      /** En otra sede, el mismo número es de otra persona. */
      readonly sedeId: string;
    };
  }
}

/** Lo que se eligió en el buscador para esta pantalla. `vez` cambia aunque se elija lo mismo otra vez. */
export function useBuscada(que: 'reserva' | 'habitacion') {
  const buscada = useRouterState({ select: (s) => s.location.state.buscada });
  const vez = useRouterState({ select: (s) => s.location.state.__TSR_key ?? '' });
  return (sedeId: string) =>
    buscada?.que === que && buscada.sedeId === sedeId ? { id: buscada.id, vez } : null;
}
