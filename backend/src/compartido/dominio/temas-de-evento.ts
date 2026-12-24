import type { TipoEvento } from './tipos-evento';

/** Las pantallas que se actualizan en vivo (ADR-0023). */
export const TEMAS_AVISO = ['calendario', 'limpieza'] as const;
export type TemaAviso = (typeof TEMAS_AVISO)[number];

const NADA: readonly TemaAviso[] = [];
const CALENDARIO: readonly TemaAviso[] = ['calendario'];
const LOS_DOS: readonly TemaAviso[] = ['calendario', 'limpieza'];

/**
 * Qué pantallas cambian con cada hecho. Están todos: uno nuevo no compila hasta decidir a quién avisa. Los pisos y tipos sin
 * habitaciones no se ven en ninguna; la autorización de datos decide si se muestra el nombre del huésped.
 */
const TEMAS_DE_EVENTO: Readonly<Record<TipoEvento, readonly TemaAviso[]>> = {
  'empresas.empresa-registrada': NADA,
  'empresas.sede-creada': NADA,
  'empresas.sede-actualizada': NADA,
  'empresas.sede-desactivada': NADA,
  'empresas.sede-reactivada': NADA,
  'empresas.roles-cambiados': NADA,
  'empresas.miembro-desactivado': NADA,
  'empresas.miembro-reactivado': NADA,
  'empresas.dueno-cambiado': NADA,
  'empresas.invitacion-creada': NADA,
  'empresas.invitacion-reenviada': NADA,
  'empresas.invitacion-anulada': NADA,
  'empresas.invitacion-aceptada': NADA,
  'suscripciones.modulo-encendido': NADA,
  'suscripciones.modulo-apagado': NADA,
  'cobros.orden-pagada': NADA,
  'cobros.orden-anulada': NADA,
  'habitaciones.piso-creado': NADA,
  'habitaciones.piso-actualizado': LOS_DOS,
  'habitaciones.piso-eliminado': NADA,
  'habitaciones.tipo-creado': NADA,
  'habitaciones.tipo-actualizado': LOS_DOS,
  'habitaciones.tipo-eliminado': NADA,
  'habitaciones.creadas': LOS_DOS,
  'habitaciones.importacion-solicitada': NADA,
  'habitaciones.importadas': LOS_DOS,
  'habitaciones.actualizada': LOS_DOS,
  'habitaciones.reactivada': LOS_DOS,
  'habitaciones.desactivada': LOS_DOS,
  'habitaciones.eliminada': LOS_DOS,
  'habitaciones.estado-cambiado': LOS_DOS,
  // Repartir deja sucias las que durmió alguien: también cambia el calendario.
  'limpieza.habitaciones-asignadas': LOS_DOS,
  'tarifas.base-cambiada': NADA,
  'tarifas.temporada-creada': NADA,
  'tarifas.temporada-actualizada': NADA,
  'tarifas.temporada-eliminada': NADA,
  'tarifas.plan-creado': NADA,
  'tarifas.plan-actualizado': NADA,
  'tarifas.plan-archivado': NADA,
  'tarifas.convenio-cambiado': NADA,
  'reservas.reserva-creada': CALENDARIO,
  // Sus reservas ya avisan.
  'reservas.grupo-creado': NADA,
  'reservas.habitaciones-apartadas': CALENDARIO,
  'reservas.apartadas-prorrogadas': CALENDARIO,
  'reservas.apartadas-liberadas': CALENDARIO,
  'reservas.estadia-cambiada': CALENDARIO,
  'reservas.reserva-cancelada': CALENDARIO,
  'reservas.no-show-marcado': CALENDARIO,
  'reservas.politicas-definidas': NADA,
  'folios.consumo-cargado': NADA,
  'folios.pago-registrado': NADA,
  'folios.consumo-anulado': NADA,
  'folios.pago-anulado': NADA,
  'folios.devolucion-registrada': NADA,
  'folios.devolucion-anulada': NADA,
  'folios.cuenta-repartida': NADA,
  'folios.caja-abierta': NADA,
  'folios.caja-descuadrada': NADA,
  'folios.caja-cerrada': NADA,
  'huespedes.huesped-registrado': NADA,
  'huespedes.huesped-actualizado': CALENDARIO,
  'huespedes.documento-revelado': NADA,
  'huespedes.contacto-definido': NADA,
  'huespedes.autorizacion-otorgada': CALENDARIO,
  'huespedes.autorizacion-revocada': CALENDARIO,
  'companias.compania-creada': NADA,
  'companias.compania-actualizada': NADA,
  'companias.compania-archivada': NADA,
  'companias.compania-reactivada': NADA,
  'identidad.sesion-abierta': NADA,
  'identidad.sesion-cerrada': NADA,
  'identidad.sesion-reusada': NADA,
  'identidad.segundo-factor-activado': NADA,
  'identidad.segundo-factor-bloqueado': NADA,
  'identidad.segundo-factor-cambiado': NADA,
  'identidad.segundo-factor-restablecido': NADA,
  'identidad.codigo-recuperacion-usado': NADA,
  'identidad.codigos-recuperacion-regenerados': NADA,
  'identidad.dispositivo-inscrito': NADA,
  'identidad.dispositivo-revocado': NADA,
  'identidad.pin-definido': NADA,
  'identidad.pin-quitado': NADA,
  'identidad.pin-bloqueado': NADA,
  'identidad.pin-agotado': NADA,
};

export const temasDeEvento = (tipo: TipoEvento): readonly TemaAviso[] => TEMAS_DE_EVENTO[tipo];
