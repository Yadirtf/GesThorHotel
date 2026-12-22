import type { Documento } from '../../dominio/documento';
import type { DocumentoProtegido } from '../../dominio/huesped';

/** De quién es el documento: cifrado para uno, no sirve en la ficha de otro. */
export interface Titular {
  readonly empresaId: string;
  readonly huespedId: string;
}

/** Cifra el número de documento y calcula la huella con la que se busca (ADR-0015). */
export interface ProtectorDocumentos {
  proteger(documento: Documento, titular: Titular): DocumentoProtegido;
  /** null si la llave ya no existe o el contenido fue alterado. */
  descubrir(protegido: DocumentoProtegido, titular: Titular): Documento | null;
  /** La huella con cada llave en uso: tras rotarla, unos quedan con la anterior. */
  indices(documento: Documento, empresaId: string): readonly Uint8Array[];
}

/** null sin CLAVE_DATOS_HUESPEDES en producción: entonces no se guarda ni se busca ningún documento. */
export const PROTECTOR_DOCUMENTOS = Symbol('ProtectorDocumentos');
