import { useAcceso } from '@/funcionalidades/acceso';
import { useSesion } from '@/funcionalidades/sesion';

import { armarMenu, type EntradaVisible } from './armar-menu';
import { entradasRegistradas } from './entradas-registradas';

/** El menú de quien tiene la sesión en su sede; vacío mientras carga, si falló o si aún no elige sede. */
export function useMenu(): readonly EntradaVisible[] {
  const acceso = useAcceso();
  const { sesion } = useSesion();
  const conPin = sesion.estado === 'activa' && sesion.perfil.conPin;
  return acceso.estado === 'listo' && acceso.sede
    ? armarMenu(entradasRegistradas, acceso.sede, conPin)
    : [];
}
