import type { Documento } from '../dominio/documento';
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
  const huella = Buffer.from(guardado.indice);
  return (protector?.indices(escrito, empresaId) ?? []).some((i) => huella.equals(i));
}

/**
 * Si el documento ya es de otra ficha guardada con una llave anterior. La base solo impide repetir la huella de la
 * vigente: tras rotar la llave, la misma cédula tendría otra y se registraría dos veces.
 */
export async function esDeOtraFicha(
  c: CambiosHuespedes,
  documento: Documento | null | undefined,
  { empresaId, huespedId }: Titular,
  protector: ProtectorDocumentos | null,
): Promise<boolean> {
  const anteriores = (documento && protector?.indices(documento, empresaId).slice(1)) ?? [];
  return anteriores.length > 0 && c.esDeOtro(anteriores, huespedId);
}
