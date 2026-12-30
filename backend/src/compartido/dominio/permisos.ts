import { CODIGO_NUCLEO, type CodigoModulo } from '@gesthor/catalogo';

/**
 * Autorización por capacidades (ADR-0013). Las rutas piden un permiso, nunca un rol: cambiar quién puede qué
 * es cambiar esta matriz (con su prueba), no tocar los controladores. Cada historia que agrega una acción
 * agrega aquí su permiso y la fila de cada rol que lo tiene.
 */
export const ROLES_SEDE = [
  'administrador',
  'recepcion',
  'ama-de-llaves',
  'camarera',
  'mantenimiento',
  'contador',
] as const;

/** Rol de una persona en una sede. El dueño no es un rol de sede: lo es de toda la empresa. */
export type RolSede = (typeof ROLES_SEDE)[number];

/** Lo que vale en la sede activa: el rol de esa sede, todo para el dueño, o mirar para dar soporte (nadie lo asigna, #118). */
export type RolEfectivo = RolSede | 'dueno' | 'soporte';

/**
 * `equipo.restablecer_verificacion` (#176), `sedes.gestionar` (#63), `huespedes.configurar` (#72), `auditoria.ver`
 * (#67) `suscripcion.ver` (#74) y `companias.fiar` (#101) no están en ninguna fila de la matriz: solo el dueño los tiene.
 */
export const PERMISOS = [
  'equipo.ver',
  'equipo.gestionar',
  'equipo.restablecer_verificacion',
  'dispositivos.gestionar',
  'sedes.gestionar',
  'habitaciones.gestionar',
  'estados.gestionar',
  'estados.limpiar',
  'estados.inspeccionar',
  'limpieza.asignar',
  'limpieza.propias',
  'tarifas.gestionar',
  'reservas.gestionar',
  // Un check-in de hace más de una hora: deshacerlo permite marcar que no llegó y cobrar menos (#98).
  'reservas.deshacer_llegada',
  'folios.gestionar',
  'folios.anular_pagos',
  // Anular lo que uno mismo recibió en su caja. Solo el dueño: si no, se cobra, se anula y la caja cuadra (#97).
  'folios.anular_propios',
  // Ver y cerrar la caja de otra persona. La propia es de quien lleva la cuenta (#97).
  'caja.supervisar',
  'politicas.gestionar',
  'huespedes.gestionar',
  'huespedes.configurar',
  'companias.gestionar',
  // Solo el nombre y el NIT, para decir por cuál viene un huésped.
  'companias.ver',
  // Ponerle o cambiarle el plazo y el tope: solo el dueño (#101).
  'companias.fiar',
  // Cuánto deben las empresas y por cuáles reservas, con su crédito (#101).
  'cartera.ver',
  // Anotar lo que pagan o retienen. Recepción no: tendría que ver cuánto deben (#101).
  'cartera.cobrar',
  // Ocupación, ingresos y lo que se recibió en caja (#110). Recepción no: son las cifras del negocio.
  'informes.ver',
  'auditoria.ver',
  'suscripcion.ver',
  'suscripcion.pagar',
] as const;

export type Permiso = (typeof PERMISOS)[number];

/**
 * El módulo del catálogo al que pertenece cada permiso (ADR-0011): la guarda de módulos lo exige en la sede. Es
 * exhaustivo, así que un permiso nuevo no compila hasta decir de qué módulo es.
 */
export const MODULO_DE_PERMISO: Readonly<Record<Permiso, CodigoModulo>> = {
  'equipo.ver': CODIGO_NUCLEO,
  'equipo.gestionar': CODIGO_NUCLEO,
  'equipo.restablecer_verificacion': CODIGO_NUCLEO,
  'dispositivos.gestionar': CODIGO_NUCLEO,
  'sedes.gestionar': CODIGO_NUCLEO,
  'habitaciones.gestionar': CODIGO_NUCLEO,
  'estados.gestionar': CODIGO_NUCLEO,
  'estados.limpiar': CODIGO_NUCLEO,
  'estados.inspeccionar': CODIGO_NUCLEO,
  'limpieza.asignar': CODIGO_NUCLEO,
  'limpieza.propias': CODIGO_NUCLEO,
  'tarifas.gestionar': CODIGO_NUCLEO,
  'reservas.gestionar': CODIGO_NUCLEO,
  'reservas.deshacer_llegada': CODIGO_NUCLEO,
  'folios.gestionar': CODIGO_NUCLEO,
  'folios.anular_pagos': CODIGO_NUCLEO,
  'folios.anular_propios': CODIGO_NUCLEO,
  'caja.supervisar': CODIGO_NUCLEO,
  'politicas.gestionar': CODIGO_NUCLEO,
  'huespedes.gestionar': CODIGO_NUCLEO,
  'huespedes.configurar': CODIGO_NUCLEO,
  'companias.gestionar': CODIGO_NUCLEO,
  'companias.ver': CODIGO_NUCLEO,
  'companias.fiar': CODIGO_NUCLEO,
  'cartera.ver': CODIGO_NUCLEO,
  'cartera.cobrar': CODIGO_NUCLEO,
  'informes.ver': CODIGO_NUCLEO,
  'auditoria.ver': CODIGO_NUCLEO,
  'suscripcion.ver': CODIGO_NUCLEO,
  'suscripcion.pagar': CODIGO_NUCLEO,
};

const MATRIZ: Readonly<Record<RolSede, readonly Permiso[]>> = {
  administrador: [
    'equipo.ver',
    'equipo.gestionar',
    'dispositivos.gestionar',
    'habitaciones.gestionar',
    'estados.gestionar',
    'estados.limpiar',
    'estados.inspeccionar',
    'limpieza.asignar',
    'tarifas.gestionar',
    'reservas.gestionar',
    'reservas.deshacer_llegada',
    'folios.gestionar',
    'folios.anular_pagos',
    'caja.supervisar',
    'politicas.gestionar',
    'huespedes.gestionar',
    'companias.gestionar',
    'companias.ver',
    'cartera.ver',
    'cartera.cobrar',
    'informes.ver',
  ],
  recepcion: [
    'estados.gestionar',
    'estados.limpiar',
    'reservas.gestionar',
    'folios.gestionar',
    'huespedes.gestionar',
    'companias.ver',
  ],
  'ama-de-llaves': [
    'estados.gestionar',
    'estados.limpiar',
    'estados.inspeccionar',
    'limpieza.asignar',
    'limpieza.propias',
  ],
  // Solo lo que le asignan (#89): ni el tablero completo ni el calendario.
  camarera: ['limpieza.propias'],
  mantenimiento: ['estados.gestionar'],
  contador: ['cartera.ver', 'informes.ver'],
};

/**
 * Los de las rutas que llevan @PermitidoASoporte, y ninguno más (ADR-0044). Tener uno de «gestionar» no deja escribir: lo
 * impiden la lista de rutas y la base.
 */
const PERMISOS_DE_SOPORTE: readonly Permiso[] = [
  'sedes.gestionar',
  'habitaciones.gestionar',
  'estados.gestionar',
  'limpieza.asignar',
  'tarifas.gestionar',
  'reservas.gestionar',
  'folios.gestionar',
  'caja.supervisar',
  'informes.ver',
];

export function permisosDe(rol: RolEfectivo): readonly Permiso[] {
  if (rol === 'soporte') return PERMISOS_DE_SOPORTE;
  return rol === 'dueno' ? PERMISOS : MATRIZ[rol];
}

/** Los módulos opcionales a los que dan paso esos permisos, sin repetir. */
export const modulosOpcionalesDe = (
  permisos: readonly Permiso[],
  moduloDe: Readonly<Record<Permiso, CodigoModulo>> = MODULO_DE_PERMISO,
): readonly CodigoModulo[] =>
  [...new Set(permisos.map((permiso) => moduloDe[permiso]))].filter((m) => m !== CODIGO_NUCLEO);

export const tienePermiso = (rol: RolEfectivo, permiso: Permiso): boolean =>
  permisosDe(rol).includes(permiso);

export const esRolSede = (valor: unknown): valor is RolSede =>
  typeof valor === 'string' && (ROLES_SEDE as readonly string[]).includes(valor);

/** Los roles de sede que tienen ese permiso. */
export const rolesCon = (permiso: Permiso): readonly RolSede[] =>
  ROLES_SEDE.filter((rol) => MATRIZ[rol].includes(permiso));

/** Roles que un administrador puede dar: los operativos. Administrador y contador solo los da un dueño. */
export const ROLES_QUE_ASIGNA_ADMINISTRADOR: readonly RolSede[] = [
  'recepcion',
  'ama-de-llaves',
  'camarera',
  'mantenimiento',
];
