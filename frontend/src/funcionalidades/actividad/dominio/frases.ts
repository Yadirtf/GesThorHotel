import type { Detalle, Movimiento, Tipo } from './actividad';
import { cerroSuCaja, contoSuCaja } from './frases-caja';
import { DE_LAS_EMPRESAS } from './frases-empresas';
import { roles } from './frases-equipo';
import { DE_LA_IDENTIDAD } from './frases-identidad';
import { precios } from './frases-precios';
import { DE_SOPORTE } from './frases-soporte';
import {
  type Contar,
  con,
  sede,
  piso,
  tipoDe,
  habitacion,
  temporada,
  plan,
  reserva,
  paraGrupo,
  enCuenta,
  persona,
  modulo,
  delModulo,
  COMO_SE_DIO,
  COMO_SE_RETIRO,
  fijo,
} from './verbos';

/** Quién y qué: «Luis Pérez» «desactivó la habitación 204». Sin `quien`, la frase se cuenta sola. */
export interface Frase {
  readonly quien: string | null;
  readonly que: string;
}

/** Una prueba o un regalo lo da GesThorHotel; lo demás se encendió al pagarlo (#74). */
const encendido: Contar = (d) => modulo((d.variante && COMO_SE_DIO[d.variante]) ?? 'encendió')(d);

const apagado: Contar = (d) => {
  const retiro = d.variante && COMO_SE_RETIRO[d.variante];
  return (retiro ? delModulo(retiro) : modulo('apagó'))(d);
};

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
  'suscripciones.modulo-apagado': apagado,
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
  'reservas.no-show-marcado': reserva('marcó que no llegó el huésped de', {
    'con-senales': ', aunque había señales de que sí llegó',
  }),
  'reservas.llegada-registrada': reserva('hizo el check-in de', {
    'ya-estaba': ', que ya estaba alojada',
  }),
  'reservas.huesped-de-llegada-registrado': reserva('agregó quién se aloja en'),
  'reservas.llegada-deshecha': reserva('deshizo el check-in de'),
  'reservas.habitacion-cambiada': reserva('cambió de habitación'),
  'reservas.hoja-firmada': reserva('guardó la firma de llegada de'),
  'reservas.firma-vista': reserva('vio la firma de llegada de'),
  'folios.consumo-cargado': enCuenta('agregó un consumo'),
  'folios.pago-registrado': enCuenta('registró un pago'),
  'folios.consumo-anulado': enCuenta('anuló un consumo'),
  'folios.pago-anulado': enCuenta('anuló un pago'),
  'folios.devolucion-registrada': enCuenta('registró una devolución'),
  'folios.devolucion-anulada': enCuenta('anuló una devolución'),
  'folios.cuenta-repartida': enCuenta('cambió quién paga'),
  'folios.saldo-trasladado': reserva('pasó a una empresa la cuenta de'),
  'folios.traslado-deshecho': reserva('le quitó a una empresa la cuenta de'),
  'folios.estadia-cerrada': reserva('hizo el check-out de'),
  'folios.salida-deshecha': reserva('deshizo el check-out de'),
  'folios.salida-anticipada': reserva('anotó que el huésped se va antes en'),
  'folios.caja-abierta': fijo('abrió su caja'),
  'folios.caja-descuadrada': contoSuCaja,
  'folios.caja-cerrada': cerroSuCaja,
  'reservas.politicas-definidas': fijo('cambió las políticas'),
  'cierre.dia-cerrado': fijo('cerró el día'),
  ...DE_LAS_EMPRESAS,
  'huespedes.huesped-registrado': fijo('registró un huésped'),
  'huespedes.huesped-actualizado': fijo('corrigió los datos de un huésped'),
  'huespedes.documento-revelado': fijo('consultó el documento de un huésped'),
  'huespedes.contacto-definido': fijo('cambió el contacto para datos personales'),
  'huespedes.autorizacion-otorgada': fijo('guardó la autorización de datos de un huésped'),
  'huespedes.autorizacion-revocada': fijo('retiró la autorización de datos de un huésped'),
  ...DE_LA_IDENTIDAD,
  ...DE_SOPORTE,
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
  if (tipo === 'suscripciones.modulo-apagado' && variante) {
    return `GesThorHotel ${apagado(detalle)}`;
  }
  const soporte = DE_SOPORTE[tipo as keyof typeof DE_SOPORTE] as Contar | undefined;
  if (soporte) return `Soporte de GesThorHotel ${soporte(detalle)}`;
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
