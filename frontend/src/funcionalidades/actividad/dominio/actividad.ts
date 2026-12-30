import type { Resultado } from '@gesthor/dominio';

import type { RolSede } from '@/compartido/dominio/roles';

import type { CAMPOS, VARIANTES } from './campos';

export const GRUPOS = [
  'reservas',
  'cuentas',
  'precios',
  'habitaciones',
  'limpieza',
  'huespedes',
  'companias',
  'equipo',
  'hotel',
] as const;
export type Grupo = (typeof GRUPOS)[number];

/**
 * Los hechos que esta versión de la app sabe contar. El contrato exige que sean los mismos de la API; si la API ya
 * tiene uno más nuevo, llega como `otro` y se cuenta sin detalle.
 */
export const TIPOS = [
  'empresas.empresa-registrada',
  'empresas.sede-creada',
  'empresas.sede-actualizada',
  'empresas.sede-desactivada',
  'empresas.sede-reactivada',
  'empresas.roles-cambiados',
  'empresas.miembro-desactivado',
  'empresas.miembro-reactivado',
  'empresas.dueno-cambiado',
  'empresas.invitacion-creada',
  'empresas.invitacion-reenviada',
  'empresas.invitacion-anulada',
  'empresas.invitacion-aceptada',
  'suscripciones.modulo-encendido',
  'suscripciones.modulo-apagado',
  'cobros.orden-pagada',
  'cobros.orden-anulada',
  'habitaciones.piso-creado',
  'habitaciones.piso-actualizado',
  'habitaciones.piso-eliminado',
  'habitaciones.tipo-creado',
  'habitaciones.tipo-actualizado',
  'habitaciones.tipo-eliminado',
  'habitaciones.creadas',
  'habitaciones.actualizada',
  'habitaciones.reactivada',
  'habitaciones.desactivada',
  'habitaciones.eliminada',
  'habitaciones.estado-cambiado',
  'habitaciones.limpieza-confirmada',
  'habitaciones.importacion-solicitada',
  'habitaciones.importadas',
  'limpieza.habitaciones-asignadas',
  'tarifas.base-cambiada',
  'tarifas.temporada-creada',
  'tarifas.temporada-actualizada',
  'tarifas.temporada-eliminada',
  'tarifas.plan-creado',
  'tarifas.plan-actualizado',
  'tarifas.plan-archivado',
  'tarifas.convenio-cambiado',
  'reservas.reserva-creada',
  'reservas.grupo-creado',
  'reservas.habitaciones-apartadas',
  'reservas.apartadas-prorrogadas',
  'reservas.apartadas-liberadas',
  'reservas.estadia-cambiada',
  'reservas.reserva-cancelada',
  'reservas.no-show-marcado',
  'reservas.llegada-registrada',
  'reservas.huesped-de-llegada-registrado',
  'reservas.llegada-deshecha',
  'reservas.habitacion-cambiada',
  'reservas.hoja-firmada',
  'reservas.firma-vista',
  'folios.consumo-cargado',
  'folios.pago-registrado',
  'folios.consumo-anulado',
  'folios.pago-anulado',
  'folios.devolucion-registrada',
  'folios.devolucion-anulada',
  'folios.cuenta-repartida',
  'folios.saldo-trasladado',
  'folios.traslado-deshecho',
  'folios.estadia-cerrada',
  'folios.salida-deshecha',
  'folios.salida-anticipada',
  'folios.pago-de-empresa-registrado',
  'folios.pago-de-empresa-anulado',
  'folios.retencion-registrada',
  'folios.retencion-anulada',
  'folios.caja-abierta',
  'folios.caja-descuadrada',
  'folios.caja-cerrada',
  'reservas.politicas-definidas',
  'cierre.dia-cerrado',
  'huespedes.huesped-registrado',
  'huespedes.huesped-actualizado',
  'huespedes.documento-revelado',
  'huespedes.contacto-definido',
  'huespedes.autorizacion-otorgada',
  'huespedes.autorizacion-revocada',
  'companias.compania-creada',
  'companias.compania-actualizada',
  'companias.compania-archivada',
  'companias.compania-reactivada',
  'identidad.sesion-abierta',
  'identidad.sesion-cerrada',
  'identidad.sesion-reusada',
  'identidad.segundo-factor-activado',
  'identidad.segundo-factor-bloqueado',
  'identidad.segundo-factor-cambiado',
  'identidad.segundo-factor-restablecido',
  'identidad.codigo-recuperacion-usado',
  'identidad.codigos-recuperacion-regenerados',
  'identidad.dispositivo-inscrito',
  'identidad.dispositivo-revocado',
  'identidad.pin-definido',
  'identidad.pin-quitado',
  'identidad.pin-bloqueado',
  'identidad.pin-agotado',
  'identidad.soporte-iniciado',
  'identidad.soporte-terminado',
  'otro',
] as const;
export type Tipo = (typeof TIPOS)[number];

export interface Cambio {
  readonly campo: (typeof CAMPOS)[number];
  /** El tipo de habitación, si es un precio. */
  readonly de: string | null;
  readonly antes: string | null;
  readonly despues: string | null;
}

export interface Detalle {
  readonly referencia: string | null;
  readonly variante: (typeof VARIANTES)[number] | null;
  readonly huespedId: string | null;
  readonly roles: readonly { readonly sede: string | null; readonly rol: RolSede }[];
  readonly campos: readonly string[];
  readonly cambios: readonly Cambio[];
}

export interface Movimiento {
  readonly id: string;
  readonly ocurridoEn: string;
  readonly tipo: Tipo;
  /** null: lo hizo el sistema, o alguien de quien ya no se sabe el nombre. */
  readonly autor: { readonly miembroId: string; readonly nombre: string } | null;
  readonly sede: string | null;
  readonly dispositivo: 'celular' | 'computador' | null;
  readonly detalle: Detalle;
}

export interface PaginaMovimientos {
  readonly movimientos: readonly Movimiento[];
  readonly siguiente: string | null;
}

export interface Consulta {
  readonly desde: string;
  readonly hasta: string;
  readonly miembroId?: string;
  readonly grupo?: Grupo;
  readonly cursor?: string;
}

export type ErrorActividad = {
  readonly tipo: 'sin-permiso' | 'sin-conexion' | 'inesperado';
};
export type Respuesta = Promise<Resultado<PaginaMovimientos, ErrorActividad>>;
