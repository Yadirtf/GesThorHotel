import { useSesion } from '@/funcionalidades/sesion';

/** El equipo es del hotel y no de una persona: ahí no se guarda nada de nadie (#203). */
export function useEquipoCompartido(): boolean {
  const { sesion, pareceCompartido } = useSesion();
  return pareceCompartido() || (sesion.estado === 'activa' && sesion.perfil.dispositivo !== null);
}
