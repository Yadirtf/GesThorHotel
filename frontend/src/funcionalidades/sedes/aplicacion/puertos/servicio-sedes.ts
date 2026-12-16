import type { Resultado } from '@gesthor/dominio';

import type { CambiosSede, ErrorSedes, Sede } from '../../dominio/sede';

type R<T> = Promise<Resultado<T, ErrorSedes>>;

/** Las sedes del hotel en la API (#63). Solo el dueño las gestiona. */
export interface ServicioSedes {
  readonly listar: () => R<readonly Sede[]>;
  readonly crear: (sede: {
    readonly sedeId: string;
    readonly nombre: string;
    readonly municipioCodigo: string;
    readonly rnt: string | null;
  }) => R<Sede>;
  readonly editar: (sedeId: string, cambios: CambiosSede) => R<Sede>;
  readonly cambiarEstado: (sedeId: string, estado: 'activa' | 'inactiva') => R<void>;
}
