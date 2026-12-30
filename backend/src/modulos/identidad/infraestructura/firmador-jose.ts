import { randomUUID } from 'node:crypto';
import { type JWTPayload, SignJWT, jwtVerify } from 'jose';
import type { FirmadorTokens } from '../aplicacion/puertos/firmador';
import {
  DURACION_TOKEN_MS,
  type MetodoToken,
  type ReclamosAcceso,
  type TokenAcceso,
} from '../dominio/acceso';
import type { LlaveFirma } from './llaves-ed25519';

const ALGORITMO = 'EdDSA';
export const EMISOR = 'gesthor-api';
export const AUDIENCIA = 'gesthor-app';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const METODOS: readonly MetodoToken[] = ['pwd', 'otp', 'pin', 'soporte'];

/**
 * Tokens de acceso EdDSA (ADR-0012): firma con la llave vigente y acepta también la anterior durante una
 * rotación. El algoritmo está fijo: un token con `alg` distinto o sin `kid` conocido no se verifica.
 */
export class FirmadorJose implements FirmadorTokens {
  constructor(
    private readonly llaves: readonly [LlaveFirma, ...LlaveFirma[]],
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  firmar(reclamos: ReclamosAcceso): Promise<TokenAcceso> {
    return this.emitir(reclamos, new Date(this.ahora().getTime() + DURACION_TOKEN_MS));
  }

  firmarSoporte(
    reclamos: Omit<ReclamosAcceso, 'metodo' | 'rotacion'>,
    venceEn: Date,
  ): Promise<TokenAcceso> {
    return this.emitir({ ...reclamos, metodo: 'soporte' }, venceEn);
  }

  private async emitir(reclamos: ReclamosAcceso, venceEn: Date): Promise<TokenAcceso> {
    const [vigente] = this.llaves;
    const emitido = this.ahora();
    const token = await new SignJWT({
      emp: reclamos.empresaId,
      sid: reclamos.sesionId,
      amr: [reclamos.metodo],
      ...(reclamos.rotacion !== undefined && { rot: reclamos.rotacion }),
    })
      .setProtectedHeader({ alg: ALGORITMO, kid: vigente.kid, typ: 'JWT' })
      .setIssuer(EMISOR)
      .setAudience(AUDIENCIA)
      .setSubject(reclamos.cuentaId)
      .setJti(randomUUID())
      .setIssuedAt(Math.floor(emitido.getTime() / 1000))
      .setExpirationTime(Math.floor(venceEn.getTime() / 1000))
      .sign(vigente.privada);
    return { token, venceEn };
  }

  async verificar(token: string): Promise<ReclamosAcceso | null> {
    try {
      const { payload } = await jwtVerify(
        token,
        (encabezado) => {
          const llave = this.llaves.find((l) => l.kid === encabezado.kid);
          if (!llave) throw new Error('kid desconocido');
          return llave.publica;
        },
        {
          algorithms: [ALGORITMO],
          issuer: EMISOR,
          audience: AUDIENCIA,
          currentDate: this.ahora(),
          requiredClaims: ['sub', 'exp', 'iat', 'jti'],
        },
      );
      return aReclamos(payload);
    } catch {
      return null;
    }
  }
}

const esRotacion = (valor: unknown): valor is number =>
  Number.isInteger(valor) && (valor as number) > 0 && (valor as number) < 2 ** 31;

function aReclamos(payload: JWTPayload): ReclamosAcceso | null {
  const { sub, emp, sid, amr, rot } = payload as JWTPayload & {
    emp?: unknown;
    sid?: unknown;
    amr?: unknown;
    rot?: unknown;
  };
  const metodo = Array.isArray(amr) ? (amr[0] as unknown) : undefined;
  const esUuid = (valor: unknown): valor is string => typeof valor === 'string' && UUID.test(valor);
  if (!esUuid(sub) || !esUuid(emp) || !esUuid(sid)) return null;
  if (!METODOS.includes(metodo as MetodoToken)) return null;
  if (rot !== undefined && !esRotacion(rot)) return null;
  return {
    cuentaId: sub,
    empresaId: emp,
    sesionId: sid,
    metodo: metodo as MetodoToken,
    ...(rot !== undefined && { rotacion: rot }),
  };
}
