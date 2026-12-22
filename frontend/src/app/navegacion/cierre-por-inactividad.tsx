import { useNavigate } from '@tanstack/react-router';

import { AvisoInactividad } from '@/funcionalidades/sesion';

import { usePendientes } from './pendientes';

/** Une el cierre por falta de uso (#203) con lo que la pantalla abierta tenga sin guardar. */
export function CierrePorInactividad() {
  const navegar = useNavigate();
  const { hay } = usePendientes();
  return <AvisoInactividad hayPendientes={hay} alSalir={() => void navegar({ to: '/entrar' })} />;
}
