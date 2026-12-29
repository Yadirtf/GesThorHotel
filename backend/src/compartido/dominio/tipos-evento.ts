/** En qué parte del hotel cae cada hecho: son los filtros del registro de actividad (#67). */
export const GRUPOS_EVENTO = [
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
export type GrupoEvento = (typeof GRUPOS_EVENTO)[number];

/**
 * Todo lo que el sistema puede registrar, con su grupo. Un evento con un tipo que no está aquí no compila, así ningún
 * cambio queda fuera del registro de actividad sin que alguien lo decida. Los de `identidad.*`, la invitación
 * aceptada y la vencida los escriben funciones de la base; una prueba compara esta lista con las migraciones.
 */
export const GRUPO_DE_EVENTO = {
  'empresas.empresa-registrada': 'hotel',
  'empresas.sede-creada': 'hotel',
  'empresas.sede-actualizada': 'hotel',
  'empresas.sede-desactivada': 'hotel',
  'empresas.sede-reactivada': 'hotel',
  'empresas.roles-cambiados': 'equipo',
  'empresas.miembro-desactivado': 'equipo',
  'empresas.miembro-reactivado': 'equipo',
  'empresas.dueno-cambiado': 'equipo',
  'empresas.invitacion-creada': 'equipo',
  'empresas.invitacion-reenviada': 'equipo',
  'empresas.invitacion-anulada': 'equipo',
  'empresas.invitacion-aceptada': 'equipo',
  'suscripciones.modulo-encendido': 'hotel',
  'suscripciones.modulo-apagado': 'hotel',
  'cobros.orden-pagada': 'hotel',
  'cobros.orden-anulada': 'hotel',
  'habitaciones.piso-creado': 'habitaciones',
  'habitaciones.piso-actualizado': 'habitaciones',
  'habitaciones.piso-eliminado': 'habitaciones',
  'habitaciones.tipo-creado': 'habitaciones',
  'habitaciones.tipo-actualizado': 'habitaciones',
  'habitaciones.tipo-eliminado': 'habitaciones',
  'habitaciones.creadas': 'habitaciones',
  'habitaciones.importacion-solicitada': 'habitaciones',
  'habitaciones.importadas': 'habitaciones',
  'habitaciones.actualizada': 'habitaciones',
  'habitaciones.reactivada': 'habitaciones',
  'habitaciones.desactivada': 'habitaciones',
  'habitaciones.eliminada': 'habitaciones',
  'habitaciones.estado-cambiado': 'limpieza',
  'habitaciones.limpieza-confirmada': 'limpieza',
  'limpieza.habitaciones-asignadas': 'limpieza',
  'tarifas.base-cambiada': 'precios',
  'tarifas.temporada-creada': 'precios',
  'tarifas.temporada-actualizada': 'precios',
  'tarifas.temporada-eliminada': 'precios',
  'tarifas.plan-creado': 'precios',
  'tarifas.plan-actualizado': 'precios',
  'tarifas.plan-archivado': 'precios',
  'tarifas.convenio-cambiado': 'precios',
  'reservas.reserva-creada': 'reservas',
  'reservas.grupo-creado': 'reservas',
  'reservas.habitaciones-apartadas': 'reservas',
  'reservas.apartadas-prorrogadas': 'reservas',
  'reservas.apartadas-liberadas': 'reservas',
  'reservas.estadia-cambiada': 'reservas',
  'reservas.reserva-cancelada': 'reservas',
  'reservas.no-show-marcado': 'reservas',
  'reservas.llegada-registrada': 'reservas',
  'reservas.huesped-de-llegada-registrado': 'reservas',
  'reservas.llegada-deshecha': 'reservas',
  'reservas.hoja-firmada': 'reservas',
  'reservas.firma-vista': 'huespedes',
  'reservas.politicas-definidas': 'hotel',
  'folios.consumo-cargado': 'cuentas',
  'folios.pago-registrado': 'cuentas',
  'folios.consumo-anulado': 'cuentas',
  'folios.pago-anulado': 'cuentas',
  'folios.devolucion-registrada': 'cuentas',
  'folios.devolucion-anulada': 'cuentas',
  'folios.cuenta-repartida': 'cuentas',
  'folios.saldo-trasladado': 'cuentas',
  'folios.traslado-deshecho': 'cuentas',
  'folios.caja-abierta': 'cuentas',
  'folios.caja-descuadrada': 'cuentas',
  'folios.caja-cerrada': 'cuentas',
  'huespedes.huesped-registrado': 'huespedes',
  'huespedes.huesped-actualizado': 'huespedes',
  'huespedes.documento-revelado': 'huespedes',
  'huespedes.contacto-definido': 'huespedes',
  'huespedes.autorizacion-otorgada': 'huespedes',
  'huespedes.autorizacion-revocada': 'huespedes',
  'companias.compania-creada': 'companias',
  'companias.compania-actualizada': 'companias',
  'companias.compania-archivada': 'companias',
  'companias.compania-reactivada': 'companias',
  'identidad.sesion-abierta': 'equipo',
  'identidad.sesion-cerrada': 'equipo',
  'identidad.sesion-reusada': 'equipo',
  'identidad.segundo-factor-activado': 'equipo',
  'identidad.segundo-factor-bloqueado': 'equipo',
  'identidad.segundo-factor-cambiado': 'equipo',
  'identidad.segundo-factor-restablecido': 'equipo',
  'identidad.codigo-recuperacion-usado': 'equipo',
  'identidad.codigos-recuperacion-regenerados': 'equipo',
  'identidad.dispositivo-inscrito': 'equipo',
  'identidad.dispositivo-revocado': 'equipo',
  'identidad.pin-definido': 'equipo',
  'identidad.pin-quitado': 'equipo',
  'identidad.pin-bloqueado': 'equipo',
  'identidad.pin-agotado': 'equipo',
} as const satisfies Readonly<Record<string, GrupoEvento>>;

export type TipoEvento = keyof typeof GRUPO_DE_EVENTO;
export const TIPOS_EVENTO = Object.keys(GRUPO_DE_EVENTO) as TipoEvento[];

export const esTipoEvento = (tipo: string): tipo is TipoEvento =>
  Object.hasOwn(GRUPO_DE_EVENTO, tipo);

export const tiposDeGrupo = (grupo: GrupoEvento): readonly TipoEvento[] =>
  TIPOS_EVENTO.filter((tipo) => GRUPO_DE_EVENTO[tipo] === grupo);

/** Lo que sigue a un prefijo: `HechoDe<'habitaciones.piso-'>` es `creado`, `actualizado` o `eliminado`. */
export type HechoDe<
  Prefijo extends string,
  T extends string = TipoEvento,
> = T extends `${Prefijo}${infer Hecho}` ? Hecho : never;
