import { type ErrorDominio, errorDominio } from '@gesthor/dominio';
import type { CodigoErrorDisponibilidad } from './errores-disponibilidad';

const MENSAJES = {
  'reserva.precio_cambio': 'El precio de esas noches cambió. Díselo al huésped antes de reservar',
  'reserva.plan_no_disponible': 'Ese plan ya no se ofrece. Elige otro o la tarifa normal',
  'reserva.habitacion_ocupada':
    'Esa habitación ya no está libre esas noches. Elige otra en el calendario',
  'reserva.id_en_uso': 'Esta reserva ya se creó con otros datos. Mírala en la lista de reservas',
  'reserva.huesped_no_disponible':
    'No podemos usar los datos de ese huésped. Elige otro o reserva sin sus datos',
  'reserva.compania_no_disponible': 'Esa empresa ya no está activa. Elige otra o sigue sin empresa',
  'reserva.huesped_no_cubre_compania':
    'El huésped no ha autorizado guardar por cuál empresa viene. Pídele permiso en su ficha o reserva sin sus datos',
  'reserva.huesped_no_encontrado': 'No encontramos a ese huésped',
  'reserva.historial_bloqueado':
    'Este huésped retiró su autorización: no se pueden ver sus reservas',
  'reserva.sede_inactiva': 'Esta sede está desactivada: no recibe reservas',
  'reserva.no_encontrada': 'No encontramos esa reserva en esta sede',
  'reserva.ya_cancelada': 'Esta reserva ya estaba cancelada',
  'reserva.penalidad_cambio': 'Lo que corresponde cobrar cambió. Díselo al huésped antes de seguir',
  'reserva.cambio_entretanto': 'Alguien cambió esta reserva hace un momento. Mira cómo quedó',
  'reserva.no_se_puede_mover':
    'Esta reserva ya empezó: solo se pueden agregar noches al final, en la misma habitación',
  'reserva.ya_llego':
    'Ya se hizo el check-in: aquí solo se le pueden agregar noches. Si fue un error, primero deshazlo',
  'reserva.ya_salio':
    'Ya se hizo el check-out: no se puede cambiar. Si fue un error, primero deshazlo en su cuenta',
  'reserva.ya_termino': 'Esta reserva ya terminó: no se puede cambiar',
  'reserva.sin_llegada':
    'Todavía no se ha hecho el check-in. Cámbiala de habitación en el calendario',
  'reserva.sale_hoy':
    'Se va hoy. Para cambiarlo de habitación, primero agrégale una noche en el calendario',
  'reserva.quitar_noches_cuesta':
    'Ya pasó el plazo para cancelar gratis: no se le pueden quitar noches',
  'reserva.plan_archivado':
    'Su plan ya no se ofrece: no se le pueden agregar noches. Haz otra reserva para esos días',
  'reserva.habitacion_no_disponible': 'Esa habitación ya no se puede usar. Elige otra',
  'reserva.habitacion_fuera_de_servicio': 'Esa habitación está fuera de servicio hoy. Elige otra',
  'reserva.no_caben_en_habitacion': 'No caben todos en esa habitación. Elige una más grande',
  'reserva.no_se_puede_cancelar': 'Hoy no se puede hacer esto con la reserva. Recarga la lista',
  'llegada.entrada_no_es_hoy': 'Quien llega sin reserva entra hoy. Para otro día, haz una reserva',
  'llegada.aun_no_es_el_dia': 'Todavía no es el día de su entrada',
  'llegada.fuera_de_fechas': 'Esta reserva ya terminó: no se puede hacer el check-in',
  'llegada.habitacion_no_lista': 'La habitación no está limpia. Márcala como limpia o elige otra',
  'llegada.ya_registrada': 'Alguien ya hizo este check-in. Mira cómo quedó',
  'llegada.deshecha': 'Ese check-in se deshizo. Mira cómo quedó y vuelve a empezar',
  'llegada.id_en_uso': 'Este check-in ya se hizo con otros datos. Mira cómo quedó',
  'llegada.no_registrada': 'Ese check-in ya no está. Mira cómo quedó',
  'llegada.saldo_trasladado':
    'Lo que debe ya pasó a la cuenta de una empresa. Primero hay que deshacer eso en su cuenta',
  'llegada.con_noches_quitadas':
    'Se anotó que se iba antes. Primero devuélvele las noches en el calendario',
  'llegada.plazo_para_deshacer':
    'Pasó más de una hora: pide a un dueño o administrador que lo deshaga',
  'firma.trazo_vacio': 'Firme en el recuadro o escriba su nombre',
  'firma.trazo_invalido': 'No pudimos leer esa firma. Bórrela y firme otra vez',
  'firma.nombre_invalido': 'Escriba su nombre completo',
  'firma.no_encontrada': 'No encontramos esa firma',
  'firma.falta_huesped': 'Falta registrar al huésped: sin sus datos no guardamos su firma',
  'firma.sin_autorizacion':
    'El huésped retiró su autorización de datos: su firma no se guarda ni se ve',
  'firma.texto_no_la_cubre':
    'Lo que autorizó el huésped no incluye su firma. Pídele permiso antes de guardarla',
  'firma.hoja_cambio':
    'La reserva cambió mientras firmaba. Pide la firma otra vez con la hoja nueva',
  'firma.ya_registrada': 'Esta hoja ya estaba firmada',
  'firma.no_disponible': 'Ahora no se pueden guardar ni ver firmas. Intenta más tarde',
  'grupo.no_encontrado': 'No encontramos ese grupo en esta sede',
  'grupo.id_en_uso': 'Este grupo ya se creó con otros datos. Míralo en la lista de grupos',
  'grupo.compania_archivada':
    'La empresa que responde por este grupo está archivada. Pide que la vuelvan a activar o haz otro grupo',
  'grupo.tope_alcanzado': 'Un grupo tiene hasta 100 habitaciones. Haz otro para las demás',
  'bloqueo.no_encontrado': 'No encontramos esas habitaciones apartadas en esta sede',
  'bloqueo.id_en_uso': 'Esto ya se apartó con otros datos. Míralo en el grupo',
  'bloqueo.ya_liberado': 'Estas habitaciones ya no están apartadas: volvieron a la venta',
  'bloqueo.cambio_entretanto':
    'Alguien cambió la fecha de estas habitaciones hace un momento. Mira cómo quedó',
  'bloqueo.muy_largo': 'Se pueden apartar hasta 31 noches seguidas',
  'bloqueo.plazo_invalido': 'Elige un día entre hoy y el de la llegada',
  'bloqueo.tope_del_grupo':
    'Este grupo ya tiene 20 fechas apartadas. Libera alguna antes de apartar más',
  'bloqueo.tope_de_la_sede':
    'Esta sede ya tiene 100 grupos de habitaciones apartadas. Libera alguno antes de apartar más',
} as const;

export type CodigoPropio = keyof typeof MENSAJES;
/** Los pone el cálculo del precio, con su mensaje. */
export type CodigoErrorPrecio =
  | 'estadia.fechas_invalidas'
  | 'estadia.muy_larga'
  | 'estadia.personas_invalidas'
  | 'estadia.no_caben'
  | 'estadia.sin_precio';
export type ErrorPrecio = ErrorDominio<CodigoErrorPrecio>;

export type CodigoErrorReserva =
  | CodigoPropio
  | 'reserva.estancia_minima'
  | 'grupo.sin_cupo'
  | CodigoErrorPrecio
  | CodigoErrorDisponibilidad;
export type ErrorReserva = ErrorDominio<CodigoErrorReserva>;

export const errorReserva = (codigo: CodigoPropio): ErrorReserva =>
  errorDominio(codigo, MENSAJES[codigo]);

export const errorEstanciaMinima = (noches: number): ErrorReserva =>
  errorDominio('reserva.estancia_minima', `Quien llega ese día se queda al menos ${noches} noches`);

/** Dice cuántas alcanzan: con eso quien llama decide sin volver a empezar. */
export const errorSinCupo = (
  tipo: string,
  quedan: number,
  pedidas: number,
  desenlace: 'reservó' | 'apartó',
): ErrorReserva =>
  errorDominio(
    'grupo.sin_cupo',
    `De ${tipo} ${quedan === 0 ? 'no quedan' : `solo ${quedan === 1 ? 'queda' : 'quedan'} ${quedan}`} y pediste ${pedidas}. No se ${desenlace} ninguna`,
  );
