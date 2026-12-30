import type { Dispositivo } from '../../../compartido/dominio/dispositivo';
import type { RolSede } from '../../../compartido/dominio/permisos';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';

/** Un hecho como quedó escrito: la carga es la del evento y puede ser de una versión vieja. */
export interface Hecho {
  readonly id: string;
  readonly ocurridoEn: Date;
  readonly tipo: string;
  readonly carga: unknown;
  readonly usuarioId: string;
  readonly sedeId: string | null;
  readonly dispositivo: Dispositivo | null;
}

/** Cómo se llama hoy cada cosa del hotel. Lo que ya no existe no está. */
export interface Nombres {
  readonly porId: ReadonlyMap<string, string>;
  /** Aparte: su id lo elige quien la registra, y podría ser el de una sede o el de un tipo de habitación. */
  readonly companias: ReadonlyMap<string, string>;
  readonly modulo: (codigo: string) => string | null;
}

/** Un valor que cambió. `de`: a qué tipo de habitación se refiere, si es un precio, o el medio de pago, si es de una caja. null: no había o ya no hay. */
export interface Cambio {
  readonly campo: CampoCambiado;
  readonly de: string | null;
  readonly antes: string | null;
  readonly despues: string | null;
}

/** Dicen cómo mostrar el valor: pesos, personas, fecha, texto, hora, días, noches, porcentaje o sí y no. */
export const CAMPOS_CAMBIADOS = [
  'precio',
  'precioUnaPersona',
  'precioAdicional',
  'personasIncluidas',
  'nombre',
  'desde',
  'hasta',
  'estanciaMinima',
  'suplemento',
  'descuento',
  'noReembolsable',
  'soloConvenio',
  'convenio',
  'horaEntrada',
  'horaSalida',
  'diasCancelacionGratis',
  'recibeNinos',
  'recibeMascotas',
  'penalidad',
  'penalidadPerdonada',
  'apartadasHasta',
  'estadoDelDia',
  'habitaciones',
  'quedaronSucias',
  'ultimoDia',
  'habitacion',
  'entrada',
  'salida',
  'total',
  'consumo',
  'pago',
  'medio',
  'motivoAnulacion',
  'empresa',
  'trasladado',
  'motivoTraslado',
  'retencion',
  'cuenta',
  'cuentas',
  'pagaHospedaje',
  'consumosRepartidos',
  'plazoDias',
  'cupo',
  'compania',
  'baseCaja',
  'diferenciaCaja',
  'motivoCaja',
  'motivoDeshacer',
  'motivoCambio',
  'otroTipo',
  'motivoSoporte',
] as const;
export type CampoCambiado = (typeof CAMPOS_CAMBIADOS)[number];

/** Lo que cambia la frase de un mismo tipo de hecho. */
export const VARIANTES = [
  'dado',
  'quitado',
  'vencida',
  'por-el-hotel',
  'prueba',
  'regalo',
  'ya-estaba',
  'con-senales',
  'vencio',
] as const;
export type Variante = (typeof VARIANTES)[number];

/** Lo que la pantalla necesita para contar el hecho. Nunca lleva datos de un huésped: solo su id. */
export interface Detalle {
  /** El nombre de lo que cambió: una persona del equipo, una sede, un tipo o las habitaciones. */
  readonly referencia: string | null;
  readonly variante: Variante | null;
  readonly huespedId: string | null;
  readonly roles: readonly { readonly sede: string | null; readonly rol: RolSede }[];
  /** Los datos que cambiaron cuando no se guardó su valor. */
  readonly campos: readonly string[];
  readonly cambios: readonly Cambio[];
}

/** Un hecho del que solo se sabe quién y cuándo. */
export const SIN_DETALLE: Detalle = {
  referencia: null,
  variante: null,
  huespedId: null,
  roles: [],
  campos: [],
  cambios: [],
};

export interface Movimiento {
  readonly id: string;
  readonly ocurridoEn: Date;
  /** `otro`: un tipo que esta versión no conoce. */
  readonly tipo: TipoEvento | 'otro';
  /** null: lo hizo el sistema, o una cuenta que ya no es del equipo. */
  readonly autor: { readonly miembroId: string; readonly nombre: string } | null;
  readonly sede: string | null;
  readonly dispositivo: Dispositivo | null;
  readonly detalle: Detalle;
}
