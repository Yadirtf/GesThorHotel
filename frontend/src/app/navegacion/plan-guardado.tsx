import type { Destino } from './volver';

/** Para quien viene de armar su plan: crear la cuenta o entrar no lo borra (#82). */
export const PlanGuardado = ({ volver }: { readonly volver: Destino | undefined }) =>
  volver?.startsWith('/arma-tu-plan') ? (
    <p className="mb-6 text-texto-suave">Guardamos el plan que armaste. Sigues con él al entrar.</p>
  ) : null;
