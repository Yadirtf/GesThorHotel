import type { Autorizacion } from '../dominio/autorizacion';
import { finalDe, type TipoDocumento } from '../dominio/documento';
import { estaBloqueado, type Huesped } from '../dominio/huesped';
import type { ProtectorDocumentos } from './puertos/protector-documentos';

/** El huésped como lo ve recepción: el documento, solo el final. */
export interface VistaHuesped {
  readonly huespedId: string;
  readonly nombres: string;
  readonly apellidos: string | null;
  /** null también si retiró su autorización. */
  readonly telefono: string | null;
  /** `terminaEn` es null si no se puede descifrar. */
  readonly documento: { readonly tipo: TipoDocumento; readonly terminaEn: string | null } | null;
  readonly version: number;
  readonly autorizacion: Autorizacion;
}

export function aVista(
  huesped: Huesped,
  empresaId: string,
  protector: ProtectorDocumentos | null,
): VistaHuesped {
  const { documento, telefono, ...resto } = huesped;
  const { huespedId } = huesped;
  const claro = documento && (protector?.descubrir(documento, { empresaId, huespedId }) ?? null);
  return {
    ...resto,
    telefono: estaBloqueado(huesped) ? null : telefono,
    documento: documento && { tipo: documento.tipo, terminaEn: claro && finalDe(claro) },
  };
}
