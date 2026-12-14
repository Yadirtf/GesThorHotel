import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { firmarPeticion, type PeticionFirmable, verificarPeticion } from '../src/index.js';

import { AHORA, firmar, llaves, OTRO, PETICION, SECRETO, SOBRE } from './comun.js';

describe('firmarPeticion y verificarPeticion', () => {
  it('una firma recién hecha se verifica y devuelve nonce y vencimiento', async () => {
    const cabecera = await firmar(PETICION, SECRETO, AHORA, 'nonce-de-prueba-0001');
    expect(cabecera).toMatch(/^k=salud-borde,t=1765000000,n=nonce-de-prueba-0001,v1=[0-9a-f]{64}$/);
    const r = await verificarPeticion(PETICION, {
      destino: 'nucleo',
      llavesDe: llaves(SECRETO),
      cabecera,
      ahora: AHORA + 10,
    });
    expect(r).toEqual({
      ok: true,
      valor: {
        emisor: 'salud-borde',
        nonce: 'nonce-de-prueba-0001',
        marcaTiempo: AHORA,
        venceEn: AHORA + 300,
      },
    });
  });

  it('acepta el cuerpo en bytes igual que en texto', async () => {
    const cabecera = await firmar();
    const enBytes = { ...PETICION, cuerpo: new TextEncoder().encode('{"a":1}') };
    expect(
      (
        await verificarPeticion(enBytes, {
          destino: 'nucleo',
          llavesDe: llaves(SECRETO),
          cabecera,
          ahora: AHORA,
        })
      ).ok,
    ).toBe(true);
  });

  it('acepta el secreto anterior durante una rotación', async () => {
    const cabecera = await firmar(PETICION, OTRO);
    const r = await verificarPeticion(PETICION, {
      destino: 'nucleo',
      llavesDe: llaves(SECRETO, OTRO),
      cabecera,
      ahora: AHORA,
    });
    expect(r.ok).toBe(true);
  });

  it.each([
    ['otro método', { ...PETICION, metodo: 'PUT' }],
    ['otra ruta', { ...PETICION, ruta: '/api/v1/borde/x?y=2' }],
    ['otro cuerpo', { ...PETICION, cuerpo: '{"a":2}' }],
    ['sin cuerpo', { metodo: 'POST', ruta: PETICION.ruta }],
  ])('rechaza la firma si cambia %s', async (_, alterada: PeticionFirmable) => {
    const cabecera = await firmar();
    const r = await verificarPeticion(alterada, {
      destino: 'nucleo',
      llavesDe: llaves(SECRETO),
      cabecera,
      ahora: AHORA,
    });
    expect(r).toEqual({ ok: false, error: 'firma-invalida' });
  });

  it('rechaza con otro secreto', async () => {
    const cabecera = await firmar(PETICION, OTRO);
    const r = await verificarPeticion(PETICION, {
      destino: 'nucleo',
      llavesDe: llaves(SECRETO),
      cabecera,
      ahora: AHORA,
    });
    expect(r).toEqual({ ok: false, error: 'firma-invalida' });
  });

  it.each([
    [AHORA - 301, 'fuera-de-ventana'],
    [AHORA + 301, 'fuera-de-ventana'],
    [AHORA + 300, null],
    [AHORA - 300, null],
  ])('ventana de 5 minutos: verificar en %i', async (ahora, error) => {
    const cabecera = await firmar();
    const r = await verificarPeticion(PETICION, {
      destino: 'nucleo',
      llavesDe: llaves(SECRETO),
      cabecera,
      ahora,
    });
    expect(r.ok ? null : r.error).toBe(error);
  });

  it.each([
    [undefined, 'sin-firma'],
    ['', 'sin-firma'],
    ['v1=abc', 'formato-invalido'],
    ['k=salud-borde,t=1,n=corto,v1=' + '0'.repeat(64), 'formato-invalido'],
    [`t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'0'.repeat(64)}`, 'formato-invalido'],
    [`k=Salud,t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'0'.repeat(64)}`, 'formato-invalido'],
    [
      `k=salud-borde,t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'A'.repeat(64)}`,
      'formato-invalido',
    ],
    [
      `k=salud-borde,t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'0'.repeat(64)},extra=1`,
      'formato-invalido',
    ],
    [
      `k=salud-borde,t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'0'.repeat(64)}`,
      'firma-invalida',
    ],
    [
      `k=cobros,t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'0'.repeat(64)}`,
      'emisor-no-permitido',
    ],
  ])('rechaza la cabecera %j', async (cabecera, error) => {
    const r = await verificarPeticion(PETICION, {
      destino: 'nucleo',
      llavesDe: llaves(SECRETO),
      cabecera,
      ahora: AHORA,
    });
    expect(r).toEqual({ ok: false, error });
  });

  it('sin una llave fuerte para el emisor, rechaza todo', async () => {
    const cabecera = await firmar();
    const r = await verificarPeticion(PETICION, {
      destino: 'nucleo',
      llavesDe: llaves('corto', ''),
      cabecera,
      ahora: AHORA,
    });
    expect(r).toEqual({ ok: false, error: 'emisor-no-permitido' });
  });

  it('no verifica peticiones mal formadas aunque la cabecera parezca válida', async () => {
    const cabecera = await firmar();
    const r = await verificarPeticion(
      { ...PETICION, ruta: '/a\nb' },
      { destino: 'nucleo', llavesDe: llaves(SECRETO), cabecera, ahora: AHORA },
    );
    expect(r).toEqual({ ok: false, error: 'peticion-invalida' });
  });

  it('no firma con un secreto débil ni con un nonce inválido', async () => {
    expect(await firmarPeticion(PETICION, { ...SOBRE, secreto: 'corto', ahora: AHORA })).toEqual({
      ok: false,
      error: 'secreto-debil',
    });
    expect(
      await firmarPeticion(PETICION, { ...SOBRE, secreto: SECRETO, ahora: AHORA, nonce: 'a,b' }),
    ).toEqual({
      ok: false,
      error: 'nonce-invalido',
    });
    for (const servicios of [
      { emisor: 'X', destino: 'nucleo' },
      { emisor: 'salud-borde', destino: '' },
    ]) {
      expect(
        await firmarPeticion(PETICION, { ...servicios, secreto: SECRETO, ahora: AHORA }),
      ).toEqual({
        ok: false,
        error: 'servicio-invalido',
      });
    }
  });

  it('cada firma usa un nonce distinto por defecto', async () => {
    const [a, b] = await Promise.all([firmar(), firmar()]);
    expect(a).not.toBe(b);
  });

  it('propiedad: toda petición firmada se verifica y cualquier byte cambiado del cuerpo la invalida', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uint8Array({ minLength: 1, maxLength: 256 }),
        fc.nat(),
        async (cuerpo, i) => {
          const peticion = { metodo: 'POST', ruta: '/w', cuerpo };
          const cabecera = await firmar(peticion);
          const ok = await verificarPeticion(peticion, {
            destino: 'nucleo',
            llavesDe: llaves(SECRETO),
            cabecera,
            ahora: AHORA,
          });
          const alterado = Uint8Array.from(cuerpo);
          const pos = i % alterado.length;
          alterado[pos] = (alterado[pos] ?? 0) ^ 0xff;
          const mal = await verificarPeticion(
            { ...peticion, cuerpo: alterado },
            { destino: 'nucleo', llavesDe: llaves(SECRETO), cabecera, ahora: AHORA },
          );
          return ok.ok && !mal.ok;
        },
      ),
      { numRuns: 50 },
    );
  });
});
