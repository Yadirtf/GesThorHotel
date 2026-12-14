import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { firmarPeticion, verificarPeticion, type PeticionFirmable } from '../src/index.js';

const SECRETO = 'a'.repeat(32) + '-secreto-de-prueba';
const OTRO = 'b'.repeat(40);
const AHORA = 1_765_000_000;
const PETICION: PeticionFirmable = {
  metodo: 'POST',
  ruta: '/api/v1/borde/x?y=1',
  cuerpo: '{"a":1}',
};

async function firmar(peticion = PETICION, secreto = SECRETO, ahora = AHORA, nonce?: string) {
  const r = await firmarPeticion(peticion, nonce ? { secreto, ahora, nonce } : { secreto, ahora });
  if (!r.ok) throw new Error(r.error);
  return r.valor;
}

describe('firmarPeticion y verificarPeticion', () => {
  it('una firma recién hecha se verifica y devuelve nonce y vencimiento', async () => {
    const cabecera = await firmar(PETICION, SECRETO, AHORA, 'nonce-de-prueba-0001');
    expect(cabecera).toMatch(/^t=1765000000,n=nonce-de-prueba-0001,v1=[0-9a-f]{64}$/);
    const r = await verificarPeticion(PETICION, {
      secretos: [SECRETO],
      cabecera,
      ahora: AHORA + 10,
    });
    expect(r).toEqual({
      ok: true,
      valor: { nonce: 'nonce-de-prueba-0001', marcaTiempo: AHORA, venceEn: AHORA + 300 },
    });
  });

  it('acepta el cuerpo en bytes igual que en texto', async () => {
    const cabecera = await firmar();
    const enBytes = { ...PETICION, cuerpo: new TextEncoder().encode('{"a":1}') };
    expect(
      (await verificarPeticion(enBytes, { secretos: [SECRETO], cabecera, ahora: AHORA })).ok,
    ).toBe(true);
  });

  it('acepta el secreto anterior durante una rotación', async () => {
    const cabecera = await firmar(PETICION, OTRO);
    const r = await verificarPeticion(PETICION, {
      secretos: [SECRETO, OTRO],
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
    const r = await verificarPeticion(alterada, { secretos: [SECRETO], cabecera, ahora: AHORA });
    expect(r).toEqual({ ok: false, error: 'firma-invalida' });
  });

  it('rechaza con otro secreto', async () => {
    const cabecera = await firmar(PETICION, OTRO);
    const r = await verificarPeticion(PETICION, { secretos: [SECRETO], cabecera, ahora: AHORA });
    expect(r).toEqual({ ok: false, error: 'firma-invalida' });
  });

  it.each([
    [AHORA - 301, 'fuera-de-ventana'],
    [AHORA + 301, 'fuera-de-ventana'],
    [AHORA + 300, null],
    [AHORA - 300, null],
  ])('ventana de 5 minutos: verificar en %i', async (ahora, error) => {
    const cabecera = await firmar();
    const r = await verificarPeticion(PETICION, { secretos: [SECRETO], cabecera, ahora });
    expect(r.ok ? null : r.error).toBe(error);
  });

  it.each([
    [undefined, 'sin-firma'],
    ['', 'sin-firma'],
    ['v1=abc', 'formato-invalido'],
    ['t=1,n=corto,v1=' + '0'.repeat(64), 'formato-invalido'],
    [`t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'A'.repeat(64)}`, 'formato-invalido'],
    [`t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'0'.repeat(64)},extra=1`, 'formato-invalido'],
    [`t=${String(AHORA)},n=nonce-de-prueba-0001,v1=${'0'.repeat(64)}`, 'firma-invalida'],
  ])('rechaza la cabecera %j', async (cabecera, error) => {
    const r = await verificarPeticion(PETICION, { secretos: [SECRETO], cabecera, ahora: AHORA });
    expect(r).toEqual({ ok: false, error });
  });

  it('sin un secreto fuerte configurado, rechaza todo', async () => {
    const cabecera = await firmar();
    const r = await verificarPeticion(PETICION, {
      secretos: ['corto', ''],
      cabecera,
      ahora: AHORA,
    });
    expect(r).toEqual({ ok: false, error: 'sin-secreto' });
  });

  it.each([
    [{ ...PETICION, metodo: 'post' }, 'metodo-invalido'],
    [{ ...PETICION, ruta: 'api/v1' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a\nPOST' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a b' }, 'ruta-invalida'],
    [{ ...PETICION, cuerpo: 'x'.repeat(1_048_577) }, 'cuerpo-demasiado-grande'],
  ])('no firma peticiones mal formadas (%#)', async (peticion: PeticionFirmable, error) => {
    expect(await firmarPeticion(peticion, { secreto: SECRETO, ahora: AHORA })).toEqual({
      ok: false,
      error,
    });
  });

  it('no verifica peticiones mal formadas aunque la cabecera parezca válida', async () => {
    const cabecera = await firmar();
    const r = await verificarPeticion(
      { ...PETICION, ruta: '/a\nb' },
      { secretos: [SECRETO], cabecera, ahora: AHORA },
    );
    expect(r).toEqual({ ok: false, error: 'peticion-invalida' });
  });

  it('no firma con un secreto débil ni con un nonce inválido', async () => {
    expect(await firmarPeticion(PETICION, { secreto: 'corto', ahora: AHORA })).toEqual({
      ok: false,
      error: 'secreto-debil',
    });
    expect(
      await firmarPeticion(PETICION, { secreto: SECRETO, ahora: AHORA, nonce: 'a,b' }),
    ).toEqual({
      ok: false,
      error: 'nonce-invalido',
    });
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
            secretos: [SECRETO],
            cabecera,
            ahora: AHORA,
          });
          const alterado = Uint8Array.from(cuerpo);
          const pos = i % alterado.length;
          alterado[pos] = (alterado[pos] ?? 0) ^ 0xff;
          const mal = await verificarPeticion(
            { ...peticion, cuerpo: alterado },
            { secretos: [SECRETO], cabecera, ahora: AHORA },
          );
          return ok.ok && !mal.ok;
        },
      ),
      { numRuns: 50 },
    );
  });
});
