import type { Resultado } from '@gesthor/dominio';

import type { Dispositivo, ErrorDispositivos } from '../../dominio/dispositivo';

type R<T> = Promise<Resultado<T, ErrorDispositivos>>;

/** Los dispositivos compartidos de la sede en la que se trabaja (#203). */
export interface ServicioDispositivos {
  readonly listar: () => R<readonly Dispositivo[]>;
  /** Marca este navegador: la API le pone una cookie que lo reconoce por 90 días. */
  readonly marcar: (nombre: string) => R<void>;
  readonly quitar: (id: string) => R<void>;
}
