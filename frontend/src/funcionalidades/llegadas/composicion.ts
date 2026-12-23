// Composición de la funcionalidad: app/ la descubre sola y la inyecta.
// ESLint impide que cualquier otra parte importe este archivo.
import type { DescriptorFuncionalidad } from '@/compartido/composicion';

/** Sin servicio propio: lee el calendario del día (#88). */
export const funcionalidad: DescriptorFuncionalidad = {
  nombre: 'llegadas',
  componer:
    () =>
    ({ children }) =>
      children,
  menu: {
    ruta: '/llegadas',
    texto: 'Llegadas',
    icono: 'entrar',
    grupo: 'principal',
    orden: 1,
    permiso: 'reservas.gestionar',
    conPin: true,
    atajo: { ruta: '/llegadas', texto: 'Ver quién llega y quién sale' },
  },
};
