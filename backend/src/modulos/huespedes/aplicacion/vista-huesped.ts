import { finalDe, type TipoDocumento } from '@gesthor/dominio';
import type { Autorizacion } from '../dominio/autorizacion';
import { cubreCompania } from '../dominio/textos-autorizacion';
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
  /** null también si la retiró, o si lo último que autorizó no la incluye. */
  readonly companiaId: string | null;
  readonly version: number;
  readonly autorizacion: Autorizacion;
}

export function aVista(
  huesped: Huesped,
  empresaId: string,
  protector: ProtectorDocumentos | null,
): VistaHuesped {
  const { documento, telefono, companiaId, ...resto } = huesped;
  const { huespedId } = huesped;
  const claro = documento && (protector?.descubrir(documento, { empresaId, huespedId }) ?? null);
  return {
    ...resto,
    telefono: estaBloqueado(huesped) ? null : telefono,
    companiaId: dejaVerCompania(huesped) ? companiaId : null,
    documento: documento && { tipo: documento.tipo, terminaEn: claro && finalDe(claro) },
  };
}

const dejaVerCompania = (huesped: Huesped): boolean =>
  !estaBloqueado(huesped) && cubreCompania(huesped.autorizacion.versionTexto);
