import { describe, expect, it } from 'vitest';
import { AesGcmConLlaves } from '../../../src/compartido/infraestructura/cifrado/aes-gcm-con-llaves';
import { CifradorAesGcm } from '../../../src/modulos/identidad/infraestructura/cifrador-aes-gcm';

const [VIEJA, NUEVA] = ['ab'.repeat(32), 'cd'.repeat(32)] as const;

describe('AES-GCM con llaves', () => {
  it('sigue leyendo un secreto de dos pasos cifrado antes de compartir el código (#72)', () => {
    const guardado = {
      cifrado: Buffer.from(
        'ca64a9900a2d7a3a5c79a75905a02f09dd62c5eca4c6a7715995ff098bb87a67a5e02ecc0851a096d4b45f329ad7d8de',
        'hex',
      ),
      llave: '706c8b62722245ce',
    };
    const claro = new CifradorAesGcm([VIEJA]).descifrar(
      guardado,
      'aaaaaaaa-0000-4000-8000-0000000000aa',
    );
    expect(claro && Buffer.from(claro).toString('hex')).toBe(
      '0102030405060708090a0b0c0d0e0f1011121314',
    );
  });

  it('tras rotar lee lo viejo y cifra con la nueva; sin la llave, con otro dueño o alterado, null', () => {
    const antes = new AesGcmConLlaves([VIEJA], 'uso');
    const despues = new AesGcmConLlaves([NUEVA, VIEJA], 'uso');
    const c = antes.cifrar(Buffer.from('123'), 'ana');
    expect(Buffer.from(despues.descifrar(c, 'ana')!).toString()).toBe('123');
    expect(despues.cifrar(Buffer.from('123'), 'ana').llave).not.toBe(c.llave);
    expect(despues.descifrar(c, 'beto')).toBeNull();
    expect(new AesGcmConLlaves([NUEVA], 'uso').descifrar(c, 'ana')).toBeNull();
    expect(new AesGcmConLlaves([VIEJA], 'otro uso').descifrar(c, 'ana')).toBeNull();
    const roto = Buffer.from(c.cifrado);
    roto[13]! ^= 1;
    expect(antes.descifrar({ ...c, cifrado: roto }, 'ana')).toBeNull();
    expect(antes.descifrar({ ...c, cifrado: roto.subarray(0, 28) }, 'ana')).toBeNull();
    expect(() => new AesGcmConLlaves([], 'uso')).toThrow();
  });
});
