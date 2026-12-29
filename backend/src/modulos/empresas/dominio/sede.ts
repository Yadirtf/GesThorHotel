import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

export type EstadoSede = 'activa' | 'inactiva';

/**
 * Una sede del hotel (#63). El NIT es el de la empresa y la resolución de facturación vive en CONTA (#44): no
 * son datos de la sede. La zona horaria es siempre America/Bogota y no se expone.
 */
export interface Sede {
  readonly sedeId: string;
  readonly nombre: string;
  /** Código DIVIPOLA de 5 dígitos; null en sedes creadas antes de #63 que aún no lo eligieron. */
  readonly municipioCodigo: string | null;
  /** Registro Nacional de Turismo; null mientras el hotel no lo tenga. */
  readonly rnt: string | null;
  readonly estado: EstadoSede;
}

/** Lo que el dueño escribe al crear una sede, ya validado. */
export interface DatosSede {
  readonly nombre: string;
  readonly municipioCodigo: string;
  readonly rnt: string | null;
}

/** Cambios de una sede: solo lo que viene; `rnt: null` lo quita. */
export interface CambiosSede {
  readonly nombre?: string;
  readonly municipioCodigo?: string;
  readonly rnt?: string | null;
}

/** Tope de sedes por hotel, activas o no: más que esto no tiene un hotel de este segmento (igual que MAXIMO_ROLES). */
export const MAXIMO_SEDES = 50;

/** El RNT es un número de hasta 10 dígitos. */
export const FORMATO_RNT = /^[0-9]{1,10}$/;

export type CodigoErrorSede =
  | 'sede.nombre_invalido'
  | 'sede.municipio_invalido'
  | 'sede.rnt_invalido'
  | 'sede.nombre_repetido'
  | 'sede.rnt_repetido'
  | 'sede.tope_alcanzado'
  | 'sede.ultima_activa'
  | 'sede.id_en_uso'
  | 'sede.no_encontrada'
  | 'sede.fuera_de_alcance'
  | 'sede.invitaciones_pendientes'
  | 'sede.con_reservas'
  | 'sede.con_cajas_abiertas'
  | 'sede.con_cuentas_por_cobrar';

export type ErrorSede = ErrorDominio<CodigoErrorSede>;

const MENSAJES: Readonly<Record<CodigoErrorSede, string>> = {
  'sede.nombre_invalido': 'Escribe el nombre de la sede, entre 2 y 120 caracteres',
  'sede.municipio_invalido': 'Elige el departamento y el municipio de la lista',
  'sede.rnt_invalido': 'El RNT son solo números, hasta 10 dígitos',
  'sede.nombre_repetido': 'Ya tienes una sede con ese nombre. Usa otro para distinguirlas',
  'sede.rnt_repetido': 'Ese RNT ya está en otra de tus sedes',
  'sede.tope_alcanzado': `Tu hotel ya tiene ${MAXIMO_SEDES} sedes, el máximo. Escríbenos si necesitas más`,
  'sede.ultima_activa': 'Tu hotel necesita al menos una sede activa',
  'sede.id_en_uso': 'Esta sede ya se creó con otros datos. Recarga la página para verla',
  'sede.no_encontrada': 'Esa sede no existe en tu hotel',
  'sede.fuera_de_alcance': 'Las sedes las gestiona un dueño del hotel',
  'sede.invitaciones_pendientes':
    'Hay invitaciones pendientes a esta sede. Anúlalas en Tu equipo antes de desactivarla',
  'sede.con_cuentas_por_cobrar':
    'Una empresa todavía le debe a esta sede. Resuélvelo antes de desactivarla',
  'sede.con_cajas_abiertas': 'Hay una caja abierta en esta sede. Ciérrala antes de desactivarla',
  'sede.con_reservas':
    'Esta sede tiene reservas o habitaciones apartadas desde hoy. Podrás desactivarla cuando terminen',
};

export const errorSede = (codigo: CodigoErrorSede): ErrorSede =>
  errorDominio(codigo, MENSAJES[codigo]);
