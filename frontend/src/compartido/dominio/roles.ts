/**
 * Roles y permisos tal como los define la API (ADR-0013). La app los usa para mostrar y ofrecer; quien
 * decide es la guarda del backend en cada petición. Si la API agrega un rol, el contrato generado deja de
 * compilar donde se lea, y este archivo es el único que hay que tocar.
 */
export const ROLES_SEDE = [
  'administrador',
  'recepcion',
  'ama-de-llaves',
  'camarera',
  'mantenimiento',
  'contador',
] as const;

export type RolSede = (typeof ROLES_SEDE)[number];

/** El rol con que alguien entra a una sede: el dueño entra a todas como dueño, y soporte solo mira (#118). */
export type RolEfectivo = RolSede | 'dueno' | 'soporte';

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
  'reservas.deshacer_llegada',
  'folios.gestionar',
  'folios.anular_pagos',
  'folios.anular_propios',
  'caja.supervisar',
  'politicas.gestionar',
  'huespedes.gestionar',
  'huespedes.configurar',
  'companias.gestionar',
  'companias.ver',
  'companias.fiar',
  'cartera.ver',
  'cartera.cobrar',
  'informes.ver',
  'auditoria.ver',
  'suscripcion.ver',
  'suscripcion.pagar',
] as const;

export type Permiso = (typeof PERMISOS)[number];

export function esPermiso(valor: string): valor is Permiso {
  return (PERMISOS as readonly string[]).includes(valor);
}

export const ETIQUETA_ROL: Readonly<Record<RolEfectivo, string>> = {
  dueno: 'Dueño',
  soporte: 'Soporte',
  administrador: 'Administrador',
  recepcion: 'Recepción',
  'ama-de-llaves': 'Ama de llaves',
  camarera: 'Camarera',
  mantenimiento: 'Mantenimiento',
  contador: 'Contador',
};

/** Lo que hace cada rol, en una línea, para elegir sin dudar al invitar o cambiar roles. */
export const RESUMEN_ROL: Readonly<Record<RolSede, string>> = {
  administrador: 'Gestiona el equipo, las habitaciones, los precios y la operación de la sede',
  recepcion: 'Reservas, llegadas, salidas y cobros',
  'ama-de-llaves': 'Ve todas las habitaciones, las reparte y las inspecciona',
  camarera:
    'Ve solo las habitaciones que le asignan y marca las que limpió. Si nadie reparte, elige Ama de llaves',
  mantenimiento: 'Daños y arreglos de las habitaciones',
  contador: 'Consulta de cuentas e informes',
};

/** Un administrador solo da roles operativos; administrador y contador los nombra un dueño. */
const OPERATIVOS: readonly RolSede[] = ['recepcion', 'ama-de-llaves', 'camarera', 'mantenimiento'];

export function rolesAsignables(esDueno: boolean): readonly RolSede[] {
  return esDueno ? ROLES_SEDE : OPERATIVOS;
}

export function esRolSede(valor: string): valor is RolSede {
  return (ROLES_SEDE as readonly string[]).includes(valor);
}
