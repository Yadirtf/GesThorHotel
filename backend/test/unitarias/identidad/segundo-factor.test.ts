import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ALFABETO_CROCKFORD, base32 } from '../../../src/modulos/identidad/dominio/base32';
import {
  formatearCodigoRecuperacion,
  leerCodigoApp,
  leerCodigoRecuperacion,
  pasoDe,
  pasosCandidatos,
  uriInscripcion,
} from '../../../src/modulos/identidad/dominio/segundo-factor';
import { CifradorAesGcm } from '../../../src/modulos/identidad/infraestructura/cifrador-aes-gcm';
import { SecretosNode } from '../../../src/modulos/identidad/infraestructura/secretos-node';
import { codigoTotp, TotpNode } from '../../../src/modulos/identidad/infraestructura/totp-node';

const RFC = Buffer.from('12345678901234567890');

describe('TOTP (RFC 6238, anexo B, SHA-1, 6 cifras)', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('a los %i s da %s', (segundos, esperado) => {
    expect(codigoTotp(RFC, pasoDe(new Date(segundos * 1000)))).toBe(esperado);
  });

  it('compara solo el código exacto del paso', () => {
    const totp = new TotpNode();
    expect(totp.coincide(RFC, 1, '287082')).toBe(true);
    expect(totp.coincide(RFC, 2, '287082')).toBe(false);
    expect(totp.coincide(RFC, 1, '28708')).toBe(false);
    expect(totp.secretoNuevo()).toHaveLength(20);
  });
});

describe('reglas del segundo factor', () => {
  it('prueba el paso actual y uno a cada lado, nunca uno ya usado', () => {
    expect(pasosCandidatos(100, null)).toEqual([100, 99, 101]);
    expect(pasosCandidatos(100, 99)).toEqual([100, 101]);
    expect(pasosCandidatos(100, 101)).toEqual([]);
  });

  it('lee el código de la app con espacios o guion, y rechaza lo demás', () => {
    expect(leerCodigoApp(' 123 456 ')).toBe('123456');
    expect(leerCodigoApp('123-456')).toBe('123456');
    expect(['12345', '1234567', '12a456', '١٢٣٤٥٦'].map(leerCodigoApp)).toEqual(
      Array(4).fill(null),
    );
  });

  it('lee un código de recuperación como lo copia una persona', () => {
    expect(leerCodigoRecuperacion('abcd-efgh-jkmn-pqrs')).toBe('ABCDEFGHJKMNPQRS');
    expect(leerCodigoRecuperacion('0O1I L000 0000 0000')).toBe('0011100000000000');
    expect(leerCodigoRecuperacion('ABCD-EFGH-JKMN-PQRU')).toBeNull();
    expect(leerCodigoRecuperacion('ABCD-EFGH')).toBeNull();
    expect(formatearCodigoRecuperacion('ABCDEFGHJKMNPQRS')).toBe('ABCD-EFGH-JKMN-PQRS');
  });

  it('base32 del RFC 4648 y el enlace que lee la app', () => {
    expect(base32(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    const uri = uriInscripcion('MZXW6YTBOI', 'ana@hotel.co');
    expect(uri).toBe(
      'otpauth://totp/GesThor%3Aana%40hotel.co?secret=MZXW6YTBOI&issuer=GesThor&algorithm=SHA1&digits=6&period=30',
    );
  });

  it('genera 10 códigos de recuperación distintos de 80 bits', () => {
    const codigos = new SecretosNode().codigosRecuperacion();
    expect(new Set(codigos).size).toBe(10);
    for (const c of codigos) {
      expect(c).toHaveLength(16);
      expect([...c].every((x) => ALFABETO_CROCKFORD.includes(x))).toBe(true);
    }
  });
});

describe('cifrado del secreto (AES-256-GCM)', () => {
  const llave = randomBytes(32).toString('hex');
  const cuenta = randomUUID();
  const secreto = randomBytes(20);

  it('cifra en 48 bytes y descifra solo para la misma cuenta', () => {
    const cifrador = new CifradorAesGcm([llave]);
    const cifrado = cifrador.cifrar(secreto, cuenta);
    expect(cifrado.cifrado).toHaveLength(48);
    expect(cifrado.llave).toMatch(/^[0-9a-f]{16}$/);
    expect(Buffer.from(cifrador.descifrar(cifrado, cuenta) ?? [])).toEqual(secreto);
    expect(cifrador.descifrar(cifrado, randomUUID())).toBeNull();
  });

  it('un byte alterado o una llave ajena no descifran', () => {
    const cifrador = new CifradorAesGcm([llave]);
    const cifrado = cifrador.cifrar(secreto, cuenta);
    const alterado = Buffer.from(cifrado.cifrado);
    alterado[20] = (alterado[20] ?? 0) ^ 1;
    expect(cifrador.descifrar({ ...cifrado, cifrado: alterado }, cuenta)).toBeNull();
    const otra = new CifradorAesGcm([randomBytes(32).toString('hex')]);
    expect(otra.descifrar(cifrado, cuenta)).toBeNull();
  });

  it('al rotar, lo cifrado con la anterior se sigue leyendo y lo nuevo usa la vigente', () => {
    const vieja = new CifradorAesGcm([llave]);
    const cifrado = vieja.cifrar(secreto, cuenta);
    const rotado = new CifradorAesGcm([randomBytes(32).toString('hex'), llave]);
    expect(Buffer.from(rotado.descifrar(cifrado, cuenta) ?? [])).toEqual(secreto);
    expect(rotado.cifrar(secreto, cuenta).llave).not.toBe(cifrado.llave);
  });
});
