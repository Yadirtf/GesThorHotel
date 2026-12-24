import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

export type HechoConvenio = 'puesto' | 'quitado';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Se acaba de poner o quitar la tarifa de convenio de la empresa que se ve. */
    convenioHecho?: HechoConvenio;
    /** El plan que se acaba de crear para ponérselo a la empresa. */
    planCreado?: string;
  }
}

/** Para decirlo una vez: al recargar o volver atrás ya no es noticia. */
export function useHechoConvenio(): HechoConvenio | null {
  const enHistorial = useRouterState({ select: (s) => s.location.state.convenioHecho });
  const [hecho] = useState(enHistorial ?? null);
  const navegar = useNavigate();
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '.', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return hecho;
}
