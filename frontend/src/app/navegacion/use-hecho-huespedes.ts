import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Lo que se acaba de hacer. Nunca datos del huésped: el historial se queda en el equipo. */
    huespedHecho?: 'registrado' | 'corregido' | 'contacto';
    /** A dónde volver tras poner el contacto. */
    contactoPara?: 'registro';
  }
}

const HECHO: Readonly<Record<string, string>> = {
  registrado: 'Guardamos la ficha',
  corregido: 'Guardamos los cambios',
  contacto: 'Guardamos el contacto',
};

/** Lo que se acaba de hacer, para decirlo una vez: al recargar o volver atrás ya no es noticia. */
export function useHechoHuespedes(): string | undefined {
  const enHistorial = useRouterState({ select: (s) => s.location.state.huespedHecho });
  const [hecho] = useState(enHistorial);
  const navegar = useNavigate();
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '.', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return hecho && HECHO[hecho];
}
