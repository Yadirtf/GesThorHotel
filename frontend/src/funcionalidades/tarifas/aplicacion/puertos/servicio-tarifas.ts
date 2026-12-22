import type { Resultado } from '@gesthor/dominio';

import type {
  CambioPrecio,
  CambiosTemporada,
  ErrorTarifas,
  PrecioDeTipo,
  Tarifas,
  Temporada,
  TemporadaNueva,
} from '../../dominio/tarifas';

type Respuesta<T> = Promise<Resultado<T, ErrorTarifas>>;

/** Las tarifas de la sede en la que se trabaja. */
export interface ServicioTarifas {
  readonly consultar: () => Respuesta<Tarifas>;
  readonly cambiarBase: (cambios: readonly CambioPrecio[]) => Respuesta<readonly PrecioDeTipo[]>;
  readonly crearTemporada: (temporada: TemporadaNueva) => Respuesta<Temporada>;
  readonly editarTemporada: (
    temporadaId: string,
    cambios: CambiosTemporada,
  ) => Respuesta<Temporada>;
  readonly eliminarTemporada: (temporadaId: string) => Respuesta<void>;
}
