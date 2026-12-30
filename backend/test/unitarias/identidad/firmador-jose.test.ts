import { randomBytes, randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import type { ReclamosAcceso } from '../../../src/modulos/identidad/dominio/acceso';
import {
  AUDIENCIA,
  EMISOR,
  FirmadorJose,
} from '../../../src/modulos/identidad/infraestructura/firmador-jose';
import { llaveDeSemilla } from '../../../src/modulos/identidad/infraestructura/llaves-ed25519';

const semilla = () => randomBytes(32).toString('hex');
const RECLAMOS: ReclamosAcceso = {
  cuentaId: randomUUID(),
  empresaId: randomUUID(),
  sesionId: randomUUID(),
  metodo: 'pwd',
};
const T0 = new Date('2026-12-15T12:00:00Z');

describe('FirmadorJose', () => {
  it('firma un token de 10 minutos y lo verifica con sus reclamos', async () => {
    const firmador = new FirmadorJose([llaveDeSemilla(semilla())], () => T0);
    const { token, venceEn } = await firmador.firmar(RECLAMOS);
    expect(venceEn).toEqual(new Date(T0.getTime() + 10 * 60_000));
    expect(await firmador.verificar(token)).toEqual(RECLAMOS);
  });

  it('lleva la rotación al renovar, y rechaza una que no sea un entero positivo (#282)', async () => {
    const firmador = new FirmadorJose([llaveDeSemilla(semilla())], () => T0);
    const con = async (rotacion: number) =>
      firmador.verificar((await firmador.firmar({ ...RECLAMOS, rotacion })).token);
    expect(await con(3)).toEqual({ ...RECLAMOS, rotacion: 3 });
    for (const mala of [0, -1, 1.5, 2 ** 31]) expect(await con(mala)).toBeNull();
  });

  it('rechaza el token vencido', async () => {
    let ahora = T0;
    const firmador = new FirmadorJose([llaveDeSemilla(semilla())], () => ahora);
    const { token } = await firmador.firmar(RECLAMOS);
    ahora = new Date(T0.getTime() + 10 * 60_000 + 1000);
    expect(await firmador.verificar(token)).toBeNull();
  });

  it('rechaza un token firmado con otra llave aunque copie el kid', async () => {
    const propia = llaveDeSemilla(semilla());
    const ajena = llaveDeSemilla(semilla());
    const falso = await new SignJWT({
      emp: RECLAMOS.empresaId,
      sid: RECLAMOS.sesionId,
      amr: ['pwd'],
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: propia.kid })
      .setIssuer(EMISOR)
      .setAudience(AUDIENCIA)
      .setSubject(RECLAMOS.cuentaId)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(ajena.privada);
    expect(await new FirmadorJose([propia]).verificar(falso)).toBeNull();
  });

  it('rechaza alg none, HS256 y basura', async () => {
    const firmador = new FirmadorJose([llaveDeSemilla(semilla())]);
    const sinFirma = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: RECLAMOS.cuentaId }),
    ).toString('base64url')}.`;
    const hs = await new SignJWT({ emp: RECLAMOS.empresaId, sid: RECLAMOS.sesionId, amr: ['pwd'] })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(RECLAMOS.cuentaId)
      .setExpirationTime('5m')
      .sign(randomBytes(32));
    for (const token of [sinFirma, hs, 'a.b.c', '']) {
      expect(await firmador.verificar(token)).toBeNull();
    }
  });

  it('rechaza audiencia o emisor ajenos y reclamos mal formados', async () => {
    const llave = llaveDeSemilla(semilla());
    const firmador = new FirmadorJose([llave]);
    const base = (aud: string, emp: unknown, amr: unknown) =>
      new SignJWT({ emp, sid: RECLAMOS.sesionId, amr })
        .setProtectedHeader({ alg: 'EdDSA', kid: llave.kid })
        .setIssuer(EMISOR)
        .setAudience(aud)
        .setSubject(RECLAMOS.cuentaId)
        .setJti(randomUUID())
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(llave.privada);
    expect(
      await firmador.verificar(await base('otra-app', RECLAMOS.empresaId, ['pwd'])),
    ).toBeNull();
    expect(await firmador.verificar(await base(AUDIENCIA, 'no-uuid', ['pwd']))).toBeNull();
    expect(
      await firmador.verificar(await base(AUDIENCIA, RECLAMOS.empresaId, ['admin'])),
    ).toBeNull();
  });

  it('durante una rotación acepta tokens de la llave anterior y firma con la nueva', async () => {
    const anterior = llaveDeSemilla(semilla());
    const nueva = llaveDeSemilla(semilla());
    const { token: viejo } = await new FirmadorJose([anterior]).firmar(RECLAMOS);
    const rotado = new FirmadorJose([nueva, anterior]);
    expect(await rotado.verificar(viejo)).toEqual(RECLAMOS);
    const { token } = await rotado.firmar(RECLAMOS);
    expect(await new FirmadorJose([anterior]).verificar(token)).toBeNull();
  });

  it('el kid es estable para la misma semilla y no revela la llave', () => {
    const s = semilla();
    expect(llaveDeSemilla(s).kid).toBe(llaveDeSemilla(s).kid);
    expect(llaveDeSemilla(s).kid).toMatch(/^[0-9a-f]{16}$/);
    expect(s).not.toContain(llaveDeSemilla(s).kid);
  });
});
