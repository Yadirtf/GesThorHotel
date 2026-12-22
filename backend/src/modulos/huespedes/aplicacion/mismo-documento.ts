import type { Documento } from '@gesthor/dominio';
import type { DocumentoProtegido } from '../dominio/huesped';
import type { CambiosHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos, Titular } from './puertos/protector-documentos';

/** Si el documento guardado es ese, sin descifrarlo: basta comparar huellas. */
export function esElDocumento(
  guardado: DocumentoProtegido | null,
  escrito: Documento | null,
  empresaId: string,
  protector: ProtectorDocumentos | null,
): boolean {
  if (!guardado || !escrito) return !guardado && !escrito;
  return (protector?.indices(escrito, empresaId) ?? []).some((i) => iguales(i, guardado.indice));
}

const iguales = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, n) => byte === b[n]);

/**
 * Si el documento ya es de otra ficha, con cualquiera de las llaves en uso. La base solo impide repetir una huella:
 * tras rotar la llave, la misma cédula tendría otra y se registraría dos veces.
 */
export async function esDeOtraFicha(
  c: CambiosHuespedes,
  documento: Documento | null | undefined,
  { empresaId, huespedId }: Titular,
  protector: ProtectorDocumentos | null,
): Promise<boolean> {
  const indices = (documento && protector?.indices(documento, empresaId)) ?? [];
  return indices.length > 0 && c.esDeOtro(indices, huespedId);
}
