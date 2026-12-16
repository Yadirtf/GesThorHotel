/**
 * Autorización por capacidades (ADR-0013). Las rutas piden un permiso, nunca un rol: cambiar quién puede qué
 * es cambiar esta matriz (con su prueba), no tocar los controladores. Cada historia que agrega una acción
 * agrega aquí su permiso y la fila de cada rol que lo tiene.
 */
export const ROLES_SEDE = [
  'administrador',
  'recepcion',
  'ama-de-llaves',
  'mantenimiento',
  'contador',
] as const;

/** Rol de una persona en una sede. El dueño no es un rol de sede: lo es de toda la empresa. */
export type RolSede = (typeof ROLES_SEDE)[number];

/** Lo que vale en la sede activa: el rol de esa sede o, para el dueño, todo. */
export type RolEfectivo = RolSede | 'dueno';

/**
 * `equipo.restablecer_verificacion` (#176) y `sedes.gestionar` (#63) no están en ninguna fila de la matriz:
 * solo el dueño los tiene.
 */
export const PERMISOS = [
  'equipo.ver',
  'equipo.gestionar',
  'equipo.restablecer_verificacion',
  'sedes.gestionar',
] as const;

export type Permiso = (typeof PERMISOS)[number];

const MATRIZ: Readonly<Record<RolSede, readonly Permiso[]>> = {
  administrador: ['equipo.ver', 'equipo.gestionar'],
  recepcion: [],
  'ama-de-llaves': [],
  mantenimiento: [],
  contador: [],
};

export function permisosDe(rol: RolEfectivo): readonly Permiso[] {
  return rol === 'dueno' ? PERMISOS : MATRIZ[rol];
}

export const tienePermiso = (rol: RolEfectivo, permiso: Permiso): boolean =>
  permisosDe(rol).includes(permiso);

export const esRolSede = (valor: unknown): valor is RolSede =>
  typeof valor === 'string' && (ROLES_SEDE as readonly string[]).includes(valor);

/** Roles que un administrador puede dar: los operativos. Administrador y contador solo los da un dueño. */
export const ROLES_QUE_ASIGNA_ADMINISTRADOR: readonly RolSede[] = [
  'recepcion',
  'ama-de-llaves',
  'mantenimiento',
];
