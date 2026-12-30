import type { ReclamosAcceso, TokenAcceso } from '../../dominio/acceso';

/** Firma y verifica los tokens de acceso (EdDSA con jose en infraestructura, ADR-0012). */
export interface FirmadorTokens {
  firmar(reclamos: ReclamosAcceso): Promise<TokenAcceso>;
  /** El de un acceso de soporte (#118): vence con él, porque no se renueva. */
  firmarSoporte(
    reclamos: Omit<ReclamosAcceso, 'metodo' | 'rotacion'>,
    venceEn: Date,
  ): Promise<TokenAcceso>;
  /** Los reclamos si el token es auténtico y vigente; null en cualquier otro caso. */
  verificar(token: string): Promise<ReclamosAcceso | null>;
}

/** null si no hay llave de firma (CLAVE_SESION en producción): entonces no se abren sesiones. */
export const FIRMADOR_TOKENS = Symbol('FirmadorTokens');
