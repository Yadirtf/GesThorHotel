import { describe, expect, it } from 'vitest';
import {
  derivarLlaveDeServicio,
  firmarPeticion,
  type PeticionFirmable,
  verificarPeticion,
} from '../src/index.js';
import { AHORA, firmar, llaves, OPENSSL_SALUD_BORDE, PETICION, SECRETO, SOBRE } from './comun.js';

describe('dirección, identidad y rutas de la firma', () => {
  it('una firma para el núcleo no sirve ante otro destino (dirección atada)', async () => {
    const cabecera = await firmar();
    const r = await verificarPeticion(PETICION, {
      destino: 'cobros',
      llavesDe: llaves(SECRETO),
      cabecera,
      ahora: AHORA,
    });
    expect(r).toEqual({ ok: false, error: 'firma-invalida' });
  });

  it('un emisor no puede hacerse pasar por otro cambiando k=', async () => {
    const cabecera = (await firmar()).replace('k=salud-borde', 'k=cobros-borde');
    const r = await verificarPeticion(PETICION, {
      destino: 'nucleo',
      llavesDe: () => [SECRETO],
      cabecera,
      ahora: AHORA,
    });
    expect(r).toEqual({ ok: false, error: 'firma-invalida' });
  });

  it('deriva una llave distinta y estable por servicio, igual que openssl en el despliegue', async () => {
    const maestro = 'm'.repeat(64);
    const a = await derivarLlaveDeServicio(maestro, 'salud-borde');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await derivarLlaveDeServicio(maestro, 'salud-borde')).toBe(a);
    expect(await derivarLlaveDeServicio(maestro, 'cobros')).not.toBe(a);
    // printf 'gesthor-borde-v1:salud-borde' | openssl dgst -sha256 -hmac "$(printf 'm%.0s' {1..64})"
    expect(a).toBe(OPENSSL_SALUD_BORDE);
  });

  it.each([
    [{ ...PETICION, metodo: 'post' }, 'metodo-invalido'],
    [{ ...PETICION, ruta: 'api/v1' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a\nPOST' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a b' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '//otro.host/x' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a\\b' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a/../b' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a/./b' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a/..' }, 'ruta-invalida'],
    [{ ...PETICION, ruta: '/a#b' }, 'ruta-invalida'],
    [{ ...PETICION, cuerpo: 'x'.repeat(1_048_577) }, 'cuerpo-demasiado-grande'],
  ])('no firma peticiones mal formadas (%#)', async (peticion: PeticionFirmable, error) => {
    expect(await firmarPeticion(peticion, { ...SOBRE, secreto: SECRETO, ahora: AHORA })).toEqual({
      ok: false,
      error,
    });
  });
});
