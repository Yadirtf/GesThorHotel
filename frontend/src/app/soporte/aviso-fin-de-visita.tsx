import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import type { MotivoFin } from '@/funcionalidades/soporte';

const TEXTOS: Readonly<
  Record<MotivoFin, (hotel: string) => { readonly titulo: string; readonly detalle: string }>
> = {
  salio: (hotel) => ({
    titulo: `Saliste de ${hotel}`,
    detalle: 'Quedó anotado en su Actividad.',
  }),
  tiempo: () => ({
    titulo: 'Se acabaron los 30 minutos',
    detalle: 'Si necesitas seguir, entra otra vez con el motivo.',
  }),
  cerrada: (hotel) => ({
    titulo: `El acceso a ${hotel} terminó`,
    detalle: 'Pudo cerrarse porque entraste a otro hotel. Si lo necesitas, entra otra vez.',
  }),
  'sin-cerrar': (hotel) => ({
    titulo: `Ya no estás viendo ${hotel}`,
    detalle:
      'No pudimos confirmar el cierre. El acceso se cierra solo a los 30 minutos de abrirlo.',
  }),
  recargo: (hotel) => ({
    titulo: `Al recargar se cerró el acceso a ${hotel}`,
    detalle: 'Si necesitas seguir, entra otra vez.',
  }),
};

/** Por qué se dejó de mirar un hotel: una sola vez, al recargar o volver atrás ya no es noticia. */
export function useFinDeVisita(): MotivoFin | undefined {
  const enHistorial = useRouterState({ select: (s) => s.location.state.soporteTermino });
  const [motivo] = useState(enHistorial);
  const navegar = useNavigate();
  useEffect(() => {
    if (enHistorial === undefined) return;
    void navegar({ to: '.', replace: true, state: {}, resetScroll: false });
  }, [enHistorial, navegar]);
  return motivo;
}

export function AvisoFinDeVisita({
  motivo,
  hotel,
}: {
  readonly motivo: MotivoFin;
  readonly hotel: string;
}) {
  // El historial lo guarda el navegador: podría traer un motivo de otra versión.
  if (!Object.hasOwn(TEXTOS, motivo)) return null;
  const { titulo, detalle } = TEXTOS[motivo](hotel);
  return (
    <ZonaEnfocada>
      <Aviso tono="info" titulo={titulo}>
        {detalle}
      </Aviso>
    </ZonaEnfocada>
  );
}
