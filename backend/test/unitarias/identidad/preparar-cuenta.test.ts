import { verify } from '@node-rs/argon2';
import { describe, expect, it } from 'vitest';
import { PrepararCuenta } from '../../../src/modulos/identidad/aplicacion/preparar-cuenta';
import { validarContrasena } from '../../../src/modulos/identidad/dominio/contrasena';
import { leerCorreo } from '../../../src/modulos/identidad/dominio/correo';
import { Semaforo } from '../../../src/compartido/infraestructura/concurrencia/semaforo';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import {
  HasheadorArgon2,
  LIMITES_ARGON2,
} from '../../../src/modulos/identidad/infraestructura/hasheador-argon2';

const hasheadorFalso = { hashear: (c: string) => Promise.resolve(`$argon2id$falso$${c.length}`) };
const preparar = new PrepararCuenta(hasheadorFalso);
const codigo = (r: { ok: true } | { ok: false; error: { codigo: string } }) =>
  r.ok ? 'ok' : r.error.codigo;

describe('correo de la cuenta', () => {
  it('normaliza mayúsculas y espacios', () => {
    expect(leerCorreo('  Duena@Hotel.CO ')).toEqual({ ok: true, valor: 'duena@hotel.co' });
  });

  it.each(['sin-arroba', 'a@b', 'a b@hotel.co', `${'x'.repeat(250)}@hotel.co`, ''])(
    'rechaza %j',
    (c) => {
      expect(codigo(leerCorreo(c))).toBe('correo.invalido');
    },
  );
});

describe('política de contraseñas (ADR-0012)', () => {
  it('cuenta caracteres, no bytes: diez letras con tilde bastan', () => {
    expect(codigo(validarContrasena('ñáéíóúñáéí', 'a@hotel.co'))).toBe('ok');
  });

  it('rechaza cortas, larguísimas, comunes y las que contienen el correo', () => {
    expect(codigo(validarContrasena('corta', 'a@hotel.co'))).toBe('contrasena.corta');
    expect(codigo(validarContrasena('x'.repeat(129), 'a@hotel.co'))).toBe('contrasena.larga');
    expect(codigo(validarContrasena('Contraseña123', 'a@hotel.co'))).toBe('contrasena.comun');
    // De la lista del NCSC (#153), sin importar mayúsculas.
    expect(codigo(validarContrasena('Liverpool1892', 'a@hotel.co'))).toBe('contrasena.comun');
    expect(codigo(validarContrasena('PASSWORD1234', 'a@hotel.co'))).toBe('contrasena.comun');
    expect(codigo(validarContrasena('recepcionista.mar', 'recepcionista.mar@hotel.co'))).toBe(
      'contrasena.igual_al_correo',
    );
    expect(codigo(validarContrasena('a@hotel.co', 'a@hotel.co'))).toBe(
      'contrasena.igual_al_correo',
    );
  });

  it('no recorta ni exige mayúsculas, números o símbolos', () => {
    expect(codigo(validarContrasena('  frase larga sin numeros  ', 'a@hotel.co'))).toBe('ok');
  });
});

describe('PrepararCuenta', () => {
  it('devuelve correo normalizado, nombre limpio y el hash, nunca la contraseña', async () => {
    const r = await preparar.ejecutar({
      correo: 'Ana@Hotel.co',
      nombre: '  Ana   María ',
      contrasena: 'una frase segura',
    });
    expect(r).toEqual({
      ok: true,
      valor: { correo: 'ana@hotel.co', nombre: 'Ana María', hash: '$argon2id$falso$16' },
    });
  });

  it('valida correo, nombre y contraseña sin calcular el hash si algo falla', async () => {
    let llamadas = 0;
    const contador = new PrepararCuenta({
      hashear: () => {
        llamadas += 1;
        return Promise.resolve('$argon2id$x');
      },
    });
    const base = { correo: 'a@hotel.co', nombre: 'Ana', contrasena: 'una frase segura' };
    expect(codigo(await contador.ejecutar({ ...base, correo: 'malo' }))).toBe('correo.invalido');
    expect(codigo(await contador.ejecutar({ ...base, nombre: ' ' }))).toBe('nombre.invalido');
    expect(codigo(await contador.ejecutar({ ...base, nombre: 'Ana\u0000Nul' }))).toBe(
      'nombre.invalido',
    );
    expect(codigo(await contador.ejecutar({ ...base, nombre: '12345' }))).toBe('nombre.invalido');
    expect(codigo(await contador.ejecutar({ ...base, nombre: 'x'.repeat(121) }))).toBe(
      'nombre.invalido',
    );
    expect(codigo(await contador.ejecutar({ ...base, contrasena: 'corta' }))).toBe(
      'contrasena.corta',
    );
    expect(llamadas).toBe(0);
  });
});

describe('HasheadorArgon2', () => {
  it('produce Argon2id con los parámetros de OWASP y verifica la contraseña', async () => {
    const hash = await new HasheadorArgon2(new Semaforo(LIMITES_ARGON2)).hashear(
      'una frase segura',
    );
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await verify(hash, 'una frase segura')).toBe(true);
    expect(await verify(hash, 'otra frase')).toBe(false);
  });

  it('pasa por el semáforo: sin cupo responde ServicioSaturado en vez de calcular otro', async () => {
    const argon = new HasheadorArgon2(new Semaforo({ maximo: 1, enEspera: 0, esperaMs: 10 }));
    const [primero, segundo] = await Promise.allSettled([
      argon.hashear('una frase segura'),
      argon.verificar('$argon2id$malo', 'x'),
    ]);
    expect(primero.status).toBe('fulfilled');
    expect(segundo.status === 'rejected' && segundo.reason).toBeInstanceOf(ServicioSaturado);
    expect(await argon.verificar('$argon2id$malo', 'x')).toBe(false);
  });
});
