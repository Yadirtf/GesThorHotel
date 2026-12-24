import type { TipoDocumento } from '@gesthor/dominio';

export const CANALES = ['presencial', 'telefono', 'whatsapp'] as const;
/** Cómo dio o retiró su permiso el huésped. */
export type Canal = (typeof CANALES)[number];

/** Del documento solo llega el final: el número completo se pide aparte y queda registrado. */
export interface DocumentoOculto {
  readonly tipo: TipoDocumento;
  /** null: ahora no se puede leer. */
  readonly terminaEn: string | null;
}
/** La empresa o agencia por la que viene (#92). */
export interface CompaniaDelHuesped {
  readonly companiaId: string;
  readonly nit: string;
  readonly razonSocial: string;
  /** El hotel ya no la usa. */
  readonly archivada: boolean;
}
export type EstadoAutorizacion = 'otorgada' | 'revocada';

export interface Huesped {
  readonly huespedId: string;
  readonly nombres: string;
  readonly apellidos: string | null;
  readonly telefono: string | null;
  readonly documento: DocumentoOculto | null;
  /** null también si no autorizó guardarla. */
  readonly compania: CompaniaDelHuesped | null;
  readonly version: number;
  readonly autorizacion: {
    /** Cada decisión tiene el siguiente. */
    readonly numero: number;
    readonly estado: EstadoAutorizacion;
    readonly versionTexto: string;
    /** Si no, antes de asociarle una empresa hay que leerle el texto nuevo. */
    readonly cubreCompania: boolean;
    readonly canal: Canal;
    readonly registradaEn: string;
  };
}

export interface Encontrado {
  readonly huespedId: string;
  readonly nombres: string;
  readonly apellidos: string | null;
  readonly telefonoTerminaEn: string | null;
  readonly documento: DocumentoOculto | null;
  readonly estado: EstadoAutorizacion;
}
export interface Encontrados {
  readonly huespedes: readonly Encontrado[];
  readonly hayMas: boolean;
}

/** Lo que se le lee hoy al huésped. Sin contacto del hotel no hay texto. */
export interface AutorizacionDatos {
  readonly abierta: boolean;
  readonly versionTexto: string;
  readonly texto: string | null;
  readonly contacto: {
    readonly responsable: number;
    readonly correo: string;
    readonly telefono: string;
  } | null;
}
/** El texto que se leyó y cómo respondió: la API lo rechaza si ya no es el vigente. */
export interface Permiso {
  readonly versionTexto: string;
  readonly responsable: number;
  readonly canal: Canal;
}

export interface DocumentoEscrito {
  readonly tipo: TipoDocumento;
  readonly numero: string;
}
export interface DatosHuesped {
  readonly nombres: string;
  readonly apellidos: string | null;
  readonly telefono: string | null;
  readonly documento: DocumentoEscrito | null;
}

export type Campos = Readonly<Record<string, string>>;

export type ErrorHuespedes =
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'no-encontrado' }
  | { readonly tipo: 'datos'; readonly campos: Campos }
  /** El documento ya es de otra ficha; null si no se pudo encontrar cuál. */
  | { readonly tipo: 'ya-registrado'; readonly huespedId: string | null }
  /** Se guardó antes, sin que llegara la respuesta, y ahora se escribió algo distinto. */
  | { readonly tipo: 'ya-guardada'; readonly huespedId: string }
  /** Otra persona cambió la ficha mientras se corregía. */
  | { readonly tipo: 'cambio-otro' }
  /** La archivaron, o ya no está: hay que elegir otra. */
  | { readonly tipo: 'compania-no-sirve' }
  /** El texto o el contacto cambiaron: hay que leerle el nuevo. */
  | { readonly tipo: 'texto-viejo' }
  | { readonly tipo: 'rechazado'; readonly codigo: string; readonly mensaje: string }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

export const nombreCompleto = ({
  nombres,
  apellidos,
}: Pick<Huesped, 'nombres' | 'apellidos'>): string =>
  apellidos ? `${nombres} ${apellidos}` : nombres;
