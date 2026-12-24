import type { Detalle, Movimiento, Tipo } from './actividad';
import { cerroSuCaja, contoSuCaja } from './frases-caja';
import { roles } from './frases-equipo';
import { precios } from './frases-precios';

/** Quién y qué: «Luis Pérez» «desactivó la habitación 204». Sin `quien`, la frase se cuenta sola. */
export interface Frase {
  readonly quien: string | null;
  readonly que: string;
}

type Contar = (detalle: Detalle, autor?: string | null) => string;

const con =
  (verbo: string, cosa: string, siNoHay: string): Contar =>
  ({ referencia }) =>
    referencia ? `${verbo} ${cosa} ${referencia}` : `${verbo} ${siNoHay}`;
const sede = (verbo: string) => con(verbo, 'la sede', 'una sede');
const piso = (verbo: string) => con(verbo, 'el piso', 'un piso');
const tipoDe = (verbo: string) => con(verbo, 'el tipo', 'un tipo de habitación');
const habitacion = (verbo: string) => con(verbo, 'la habitación', 'una habitación');
const temporada = (verbo: string) => con(verbo, 'la temporada', 'una temporada');
const plan = (verbo: string) => con(verbo, 'el plan', 'un plan');
const compania = (verbo: string) => con(verbo, 'la empresa', 'una empresa');
type Notas = Partial<Record<NonNullable<Detalle['variante']>, string>>;
const reserva =
  (verbo: string, notas: Notas = {}): Contar =>
  (d) =>
    `${con(verbo, 'la reserva', 'una reserva')(d)}${(d.variante && notas[d.variante]) ?? ''}`;
const paraGrupo = (verbo: string, preposicion: 'para el' | 'del') =>
  con(verbo, `${preposicion} grupo`, preposicion === 'del' ? 'de un grupo' : 'para un grupo');
const enCuenta = (verbo: string) =>
  con(verbo, 'en la cuenta de la reserva', 'en la cuenta de una reserva');
const persona = (verbo: string, preposicion = 'a') =>
  con(verbo, preposicion, `${preposicion} alguien del equipo`);
const modulo = (verbo: string) => con(verbo, 'el módulo', 'un módulo');
const COMO_SE_DIO: Notas = {
  prueba: 'dio de prueba',
  regalo: 'regaló',
};
const fijo =
  (texto: string): Contar =>
  () =>
    texto;

/** Una prueba o un regalo lo da GesThorHotel; lo demás se encendió al pagarlo (#74). */
const encendido: Contar = (d) => modulo((d.variante && COMO_SE_DIO[d.variante]) ?? 'encendió')(d);

function estadoDelDia(detalle: Detalle): string {
  const nuevo = detalle.cambios.find(({ campo }) => campo === 'estadoDelDia')?.despues;
  if (nuevo === 'fuera-de-servicio') return `${habitacion('dejó')(detalle)} fuera de servicio`;
  return nuevo
    ? `${habitacion('marcó')(detalle)} como ${nuevo}`
    : habitacion('cambió el estado de')(detalle);
}

const cuantasHabitaciones = (n: string | null): string =>
  n === null ? 'habitaciones' : n === '1' ? '1 habitación' : `${n} habitaciones`;

/** Exhaustivo: un hecho nuevo del contrato no compila hasta tener su frase. */
const QUE: Readonly<Record<Tipo, Contar>> = {
  'empresas.empresa-registrada': fijo('registró el hotel'),
  'empresas.sede-creada': sede('creó'),
  'empresas.sede-actualizada': ({ referencia }) =>
    `cambió los datos de ${referencia ? `la sede ${referencia}` : 'una sede'}`,
  'empresas.sede-desactivada': sede('desactivó'),
  'empresas.sede-reactivada': sede('reactivó'),
  'empresas.roles-cambiados': roles,
  'empresas.miembro-desactivado': persona('quitó el acceso'),
  'empresas.miembro-reactivado': persona('devolvió el acceso'),
  'empresas.dueno-cambiado': (d) =>
    persona(`${d.variante === 'dado' ? 'dio' : 'quitó'} el acceso de dueño`)(d),
  'empresas.invitacion-creada': persona('invitó'),
  'empresas.invitacion-reenviada': persona('renovó la invitación', 'de'),
  'empresas.invitacion-anulada': persona('anuló la invitación', 'de'),
  'empresas.invitacion-aceptada': fijo('se unió al equipo'),
  'suscripciones.modulo-encendido': encendido,
  'suscripciones.modulo-apagado': modulo('apagó'),
  'cobros.orden-pagada': ({ referencia }) => `pagó el plan${referencia ? ` ${referencia}` : ''}`,
  'cobros.orden-anulada': ({ referencia }) =>
    `tuvo una devolución del pago del plan${referencia ? ` ${referencia}` : ''}`,
  'habitaciones.piso-creado': piso('creó'),
  'habitaciones.piso-actualizado': piso('cambió'),
  'habitaciones.piso-eliminado': piso('eliminó'),
  'habitaciones.tipo-creado': tipoDe('creó'),
  'habitaciones.tipo-actualizado': tipoDe('cambió'),
  'habitaciones.tipo-eliminado': tipoDe('eliminó'),
  'habitaciones.creadas': ({ referencia }) =>
    referencia?.includes(' a ')
      ? `agregó las habitaciones ${referencia}`
      : habitacion('agregó')({ referencia } as Detalle),
  'habitaciones.actualizada': ({ referencia }) =>
    `cambió los datos de ${referencia ? `la habitación ${referencia}` : 'una habitación'}`,
  'habitaciones.reactivada': habitacion('reactivó'),
  'habitaciones.desactivada': habitacion('desactivó'),
  'habitaciones.eliminada': habitacion('eliminó'),
  'habitaciones.estado-cambiado': estadoDelDia,
  'habitaciones.limpieza-confirmada': habitacion('confirmó que sigue limpia'),
  'habitaciones.importacion-solicitada': ({ referencia }) =>
    `subió un Excel con ${cuantasHabitaciones(referencia)}`,
  'habitaciones.importadas': ({ referencia }) =>
    `creó ${cuantasHabitaciones(referencia)} desde Excel`,
  'limpieza.habitaciones-asignadas': (d) =>
    d.variante === 'quitado'
      ? 'dejó habitaciones sin quien las limpie'
      : persona('asignó habitaciones')(d),
  'tarifas.base-cambiada': precios,
  'tarifas.temporada-creada': temporada('creó'),
  'tarifas.temporada-actualizada': temporada('cambió'),
  'tarifas.temporada-eliminada': temporada('eliminó'),
  'tarifas.plan-creado': plan('creó'),
  'tarifas.plan-actualizado': plan('cambió'),
  'tarifas.plan-archivado': plan('archivó'),
  'tarifas.convenio-cambiado': con(
    'cambió',
    'la tarifa de convenio de',
    'la tarifa de convenio de una empresa',
  ),
  'reservas.reserva-creada': reserva('creó'),
  'reservas.grupo-creado': con('creó', 'el grupo', 'un grupo'),
  'reservas.habitaciones-apartadas': paraGrupo('apartó habitaciones', 'para el'),
  'reservas.apartadas-prorrogadas': paraGrupo(
    'cambió hasta cuándo se apartan las habitaciones',
    'del',
  ),
  'reservas.apartadas-liberadas': paraGrupo(
    'devolvió a la venta las habitaciones apartadas',
    'del',
  ),
  'reservas.estadia-cambiada': reserva('cambió'),
  'reservas.reserva-cancelada': reserva('canceló', {
    'por-el-hotel': ' por un error o problema del hotel, sin cobro',
  }),
  'reservas.no-show-marcado': ({ referencia }) =>
    `marcó que no llegó el huésped de ${referencia ? `la reserva ${referencia}` : 'una reserva'}`,
  'reservas.llegada-registrada': reserva('hizo el check-in de', {
    'ya-estaba': ', que ya estaba alojada',
  }),
  'reservas.huesped-de-llegada-registrado': reserva('agregó quién se aloja en'),
  'reservas.llegada-deshecha': reserva('deshizo el check-in de'),
  'reservas.hoja-firmada': reserva('guardó la firma de llegada de'),
  'reservas.firma-vista': reserva('vio la firma de llegada de'),
  'folios.consumo-cargado': enCuenta('agregó un consumo'),
  'folios.pago-registrado': enCuenta('registró un pago'),
  'folios.consumo-anulado': enCuenta('anuló un consumo'),
  'folios.pago-anulado': enCuenta('anuló un pago'),
  'folios.devolucion-registrada': enCuenta('registró una devolución'),
  'folios.devolucion-anulada': enCuenta('anuló una devolución'),
  'folios.cuenta-repartida': enCuenta('cambió quién paga'),
  'folios.caja-abierta': fijo('abrió su caja'),
  'folios.caja-descuadrada': contoSuCaja,
  'folios.caja-cerrada': cerroSuCaja,
  'reservas.politicas-definidas': fijo('cambió las políticas'),
  'companias.compania-creada': compania('registró'),
  'companias.compania-actualizada': ({ referencia }) =>
    `cambió los datos de ${referencia ? `la empresa ${referencia}` : 'una empresa'}`,
  'companias.compania-archivada': compania('archivó'),
  'companias.compania-reactivada': compania('volvió a usar'),
  'huespedes.huesped-registrado': fijo('registró un huésped'),
  'huespedes.huesped-actualizado': fijo('corrigió los datos de un huésped'),
  'huespedes.documento-revelado': fijo('consultó el documento de un huésped'),
  'huespedes.contacto-definido': fijo('cambió el contacto para datos personales'),
  'huespedes.autorizacion-otorgada': fijo('guardó la autorización de datos de un huésped'),
  'huespedes.autorizacion-revocada': fijo('retiró la autorización de datos de un huésped'),
  'identidad.sesion-abierta': fijo('entró a la app'),
  'identidad.sesion-cerrada': fijo('salió de la app'),
  'identidad.sesion-reusada': fijo('tuvo una sesión sospechosa y la cerramos'),
  'identidad.segundo-factor-activado': fijo('activó su verificación en dos pasos'),
  'identidad.segundo-factor-bloqueado': fijo('quedó en pausa por varios códigos equivocados'),
  'identidad.segundo-factor-cambiado': fijo('cambió el celular de su verificación'),
  'identidad.segundo-factor-restablecido': persona('restableció la verificación', 'de'),
  'identidad.codigo-recuperacion-usado': fijo('entró con un código de recuperación'),
  'identidad.codigos-recuperacion-regenerados': fijo('generó nuevos códigos de recuperación'),
  'identidad.dispositivo-inscrito': ({ referencia }) =>
    `marcó ${referencia ? `«${referencia}»` : 'un dispositivo'} como dispositivo compartido`,
  'identidad.dispositivo-revocado': ({ referencia }) =>
    `quitó ${referencia ? `«${referencia}»` : 'un dispositivo'} de los dispositivos compartidos`,
  'identidad.pin-definido': fijo('creó o cambió su PIN'),
  'identidad.pin-quitado': fijo('quitó su PIN'),
  'identidad.pin-bloqueado': ({ referencia }) =>
    `falló cinco veces su PIN${referencia ? ` en «${referencia}»` : ''} y deberá usar su contraseña`,
  'identidad.pin-agotado': fijo('agotó los intentos de PIN de un dispositivo compartido'),
  otro: fijo('hizo un cambio'),
};

/** Lo que hace el sistema solo, dicho sin inventarle un autor. */
function sinAutor({ tipo, detalle }: Movimiento): string | null {
  const { referencia, variante } = detalle;
  if (tipo === 'empresas.invitacion-anulada' && variante === 'vencida') {
    return `La invitación de ${referencia ?? 'alguien'} venció y se retiró`;
  }
  if (tipo === 'identidad.pin-agotado') {
    return `Hubo muchos PIN equivocados${referencia ? ` en «${referencia}»` : ''}: por un día solo acepta contraseña`;
  }
  if (tipo === 'suscripciones.modulo-encendido' && variante) {
    return `GesThorHotel ${encendido(detalle)}`;
  }
  const estado = {
    'suscripciones.modulo-encendido': 'encendió',
    'suscripciones.modulo-apagado': 'apagó',
  };
  const verbo = tipo in estado ? estado[tipo as keyof typeof estado] : null;
  return verbo ? `Se ${verbo} ${referencia ? `el módulo ${referencia}` : 'un módulo'}` : null;
}

export function contar(movimiento: Movimiento): Frase {
  const { autor, tipo, detalle } = movimiento;
  const sola = autor ? null : sinAutor(movimiento);
  if (sola) return { quien: null, que: sola };
  return {
    quien: autor?.nombre ?? 'Alguien que ya no está en el equipo',
    que: QUE[tipo](detalle, autor?.nombre),
  };
}
