import { createHmac } from 'node:crypto';
import {
  AesGcmConLlaves,
  derivarLlave,
} from '../../../compartido/infraestructura/cifrado/aes-gcm-con-llaves';
import type { ProtectorDocumentos, Titular } from '../aplicacion/puertos/protector-documentos';
import type { Documento, TipoDocumento } from '../dominio/documento';
import type { DocumentoProtegido } from '../dominio/huesped';

/**
 * Documentos con CLAVE_DATOS_HUESPEDES (ADR-0015): AES-256-GCM para leerlos y HMAC-SHA256 para buscarlos, cada uno
 * con su subllave. La huella incluye la empresa: la misma cédula en dos hoteles no se puede relacionar.
 */
export class ProtectorDocumentosNode implements ProtectorDocumentos {
  private readonly aes: AesGcmConLlaves;
  private readonly llavesIndice: readonly Buffer[];

  /** `llaves` en hexadecimal, vigente primero; al menos una. */
  constructor(llaves: readonly string[]) {
    this.aes = new AesGcmConLlaves(llaves, 'gesthor/huesped/cifrado/v1');
    this.llavesIndice = llaves.map((hex) => derivarLlave(hex, 'gesthor/huesped/indice/v1'));
  }

  proteger(documento: Documento, titular: Titular): DocumentoProtegido {
    const { tipo, numero } = documento;
    const [indice] = this.indices(documento, titular.empresaId);
    if (!indice) throw new Error('Sin llave para la huella del documento');
    return { tipo, indice, ...this.aes.cifrar(Buffer.from(numero), atadura(titular, tipo)) };
  }

  descubrir(protegido: DocumentoProtegido, titular: Titular): Documento | null {
    const { tipo } = protegido;
    const claro = this.aes.descifrar(protegido, atadura(titular, tipo));
    return claro && { tipo, numero: Buffer.from(claro).toString() };
  }

  indices({ tipo, numero }: Documento, empresaId: string): readonly Uint8Array[] {
    return this.llavesIndice.map((llave) =>
      createHmac('sha256', llave).update(`v1|${empresaId}|${tipo}|${numero}`).digest(),
    );
  }
}

/** Dato asociado del cifrado: copiarlo a otra ficha, a otra empresa o cambiarle el tipo lo vuelve ilegible. */
const atadura = ({ empresaId, huespedId }: Titular, tipo: TipoDocumento): string =>
  `gesthor:huesped:documento:v1:${empresaId}:${huespedId}:${tipo}`;
