import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { componerSesiones } from '../../../src/modulos/identidad/infraestructura/componer-sesiones';
import { HasheadorArgon2 } from '../../../src/modulos/identidad/infraestructura/hasheador-argon2';
import { huella } from '../../../src/modulos/identidad/infraestructura/huella';
import { SecretosNode } from '../../../src/modulos/identidad/infraestructura/secretos-node';

const reloj = { ahora: () => new Date() };
const ejecutorFalso = { ejecutar: () => Promise.reject(new Error('sin base')) };

describe('piezas de infraestructura de la sesión', () => {
  it('el refresh trae 256 bits en base64url y nunca se repite', () => {
    const secretos = new SecretosNode();
    const muestras = new Set(Array.from({ length: 50 }, () => secretos.refresh()));
    expect(muestras.size).toBe(50);
    for (const refresh of muestras) expect(Buffer.from(refresh, 'base64url')).toHaveLength(32);
  });

  it('la huella es SHA-256: 32 bytes, estable y distinta por entrada', () => {
    expect(huella('a')).toHaveLength(32);
    expect(huella('a').equals(huella('a'))).toBe(true);
    expect(huella('a').equals(huella('b'))).toBe(false);
  });

  it('Argon2 verifica la buena, rechaza la mala y un hash dañado sin lanzar', async () => {
    const argon = new HasheadorArgon2();
    const hash = await argon.hashear('una frase segura');
    expect(await argon.verificar(hash, 'una frase segura')).toBe(true);
    expect(await argon.verificar(hash, 'otra frase')).toBe(false);
    expect(await argon.verificar('no-es-un-hash', 'x')).toBe(false);
    await expect(argon.compararSinCuenta('lo que sea')).resolves.toBeUndefined();
  });

  it('sin llave o sin base no hay firmador; con llave y base, sí', () => {
    const llave = randomBytes(32).toString('hex');
    expect(componerSesiones.firmador([], reloj, ejecutorFalso)).toBeNull();
    expect(componerSesiones.firmador([llave], reloj, null)).toBeNull();
    expect(componerSesiones.firmador([llave, llave], reloj, ejecutorFalso)).not.toBeNull();
  });

  it('sin base los repositorios fallan en voz alta en vez de inventar datos', () => {
    const r = componerSesiones.repositorios(null);
    expect(() => r.credenciales.leer('a@b.co')).toThrow(/DATABASE_URL/);
    expect(() =>
      r.sesiones.vigente({ cuentaId: '', empresaId: '', sesionId: '', metodo: 'pwd' }),
    ).toThrow();
    expect(componerSesiones.repositorios(ejecutorFalso).sesiones).toBeDefined();
  });
});
