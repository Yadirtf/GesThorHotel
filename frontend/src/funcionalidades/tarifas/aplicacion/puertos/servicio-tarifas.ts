import type { Resultado } from '@gesthor/dominio';

import type { AjustesPlan, Plan } from '../../dominio/planes';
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
  readonly crearPlan: (plan: Plan) => Respuesta<Plan>;
  readonly ajustarPlan: (planId: string, ajustes: AjustesPlan) => Respuesta<Plan>;
  readonly archivarPlan: (planId: string) => Respuesta<void>;
  /** La tarifa de convenio que tiene una empresa en la sede; null: ninguna. */
  readonly convenioDe: (companiaId: string) => Respuesta<Plan | null>;
  readonly cambiarConvenio: (companiaId: string, planId: string | null) => Respuesta<Plan | null>;
}
