import type { Resultado } from '@gesthor/dominio';

import type { ErrorImportacion, FilaPorCrear, Importacion } from '../../dominio/importacion';

type Respuesta<T> = Promise<Resultado<T, ErrorImportacion>>;

export interface ServicioImportacion {
  /** Con el mismo id y las mismas filas se puede repetir: no crea dos veces. */
  readonly enviar: (
    importacionId: string,
    filas: readonly FilaPorCrear[],
  ) => Respuesta<Importacion>;
  readonly consultar: (importacionId: string) => Respuesta<Importacion>;
  /** La más reciente del último día, o null. */
  readonly ultima: () => Respuesta<Importacion | null>;
}
