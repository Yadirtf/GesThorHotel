import type { PoliticasVigentes, Respuesta } from '../../dominio/politicas';

export interface ServicioPoliticas {
  readonly consultar: () => Respuesta<PoliticasVigentes>;
  /** `version` es la que tenía a la vista quien guarda. */
  readonly guardar: (politicas: PoliticasVigentes) => Respuesta<PoliticasVigentes>;
}
