import type { Dinero } from '@gesthor/dominio';

/** Una empresa o agencia a la que el hotel le factura (#92). «Empresa» en pantalla; en el código, `compania`. */
export interface Compania {
  readonly companiaId: string;
  /** Con su dígito de verificación: «900373913-4». */
  readonly nit: string;
  readonly razonSocial: string;
  readonly correo: string | null;
  readonly telefono: string | null;
  /** null: paga al salir. */
  readonly credito: Credito | null;
  readonly archivada: boolean;
  readonly version: number;
}

/** Lo que basta para elegirla: quien atiende huéspedes no ve su contacto ni su crédito. */
export type CompaniaOpcion = Pick<Compania, 'companiaId' | 'nit' | 'razonSocial'>;
export interface Opciones {
  readonly companias: readonly CompaniaOpcion[];
  readonly hayMas: boolean;
}

export interface Credito {
  readonly plazoDias: number;
  /** Lo máximo que puede deber al tiempo; null, sin tope. */
  readonly cupo: Dinero | null;
}

export interface Busqueda {
  readonly texto: string;
  readonly archivadas: boolean;
}

export interface CompaniasEncontradas {
  readonly companias: readonly Compania[];
  readonly hayMas: boolean;
  readonly hayArchivadas: boolean;
}

export type Campos = Readonly<Record<string, string>>;

export type ErrorCompanias =
  | { readonly tipo: 'sin-permiso' | 'no-encontrada' | 'sin-conexion' | 'inesperado' }
  /** Todavía debe: no se archiva. */
  | { readonly tipo: 'con-saldo' }
  /** Otra persona la cambió mientras tanto. */
  | { readonly tipo: 'cambio-antes' }
  | { readonly tipo: 'datos'; readonly campos: Campos }
  /** Ya hay una con ese NIT: `cual` es la que está, si se pudo encontrar. */
  | { readonly tipo: 'repetida'; readonly archivada: boolean; readonly cual: Compania | null }
  /** Una regla del hotel, con su mensaje ya escrito por la API. */
  | { readonly tipo: 'rechazado'; readonly mensaje: string };
