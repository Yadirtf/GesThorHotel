import type { Permiso, RolEfectivo } from '@/compartido/dominio/roles';

const RECEPCION: readonly Permiso[] = [
  'estados.gestionar',
  'estados.limpiar',
  'reservas.gestionar',
  'huespedes.gestionar',
];
const ADMINISTRADOR: readonly Permiso[] = [
  'equipo.ver',
  'equipo.gestionar',
  'habitaciones.gestionar',
  'tarifas.gestionar',
  'politicas.gestionar',
  'companias.gestionar',
  'estados.inspeccionar',
  'limpieza.asignar',
  ...(['cartera.ver', 'cartera.cobrar', 'informes.ver'] as const),
  ...RECEPCION,
];
const SOPORTE: readonly Permiso[] = [
  ...(['sedes.gestionar', 'habitaciones.gestionar', 'estados.gestionar'] as const),
  ...(['limpieza.asignar', 'tarifas.gestionar', 'reservas.gestionar'] as const),
  ...(['folios.gestionar', 'caja.supervisar', 'informes.ver'] as const),
];
/** Los mismos permisos que da la API a cada rol (backend/src/compartido/dominio/permisos.ts). */
export const PERMISOS_DE: Readonly<Record<RolEfectivo, readonly Permiso[]>> = {
  dueno: [
    ...ADMINISTRADOR,
    'sedes.gestionar',
    'huespedes.configurar',
    'auditoria.ver',
    'suscripcion.ver',
    'suscripcion.pagar',
  ],
  administrador: ADMINISTRADOR,
  recepcion: RECEPCION,
  'ama-de-llaves': [
    'estados.gestionar',
    'estados.limpiar',
    'estados.inspeccionar',
    'limpieza.asignar',
    'limpieza.propias',
  ],
  camarera: ['limpieza.propias'],
  mantenimiento: ['estados.gestionar'],
  contador: ['cartera.ver', 'informes.ver'],
  // Quien mira el hotel para dar soporte (#118): ni equipo, ni huéspedes, ni empresas.
  soporte: SOPORTE,
};
