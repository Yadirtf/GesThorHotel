import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { PermisosDeHuespedes } from './puertos/empresas';

/** Si se puede decir cuál empresa paga: quien se aloja retiró su permiso, o el que dio no la incluye (ADR-0026, punto 13). */
export const seDiceLaEmpresa = async (
  huespedes: PermisosDeHuespedes,
  contexto: ContextoEmpresa,
  huespedId: string | null,
): Promise<boolean> =>
  huespedId === null ||
  (await huespedes.leer(contexto, [huespedId])).get(huespedId)?.cubreCompania === true;
