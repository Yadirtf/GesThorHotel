import { describe, expect, it } from 'vitest';
import {
  mismaSede,
  validarCambiosSede,
  validarDesactivar,
  validarNuevaSede,
} from '../../../src/modulos/empresas/dominio/politica-sedes';
import { MAXIMO_SEDES } from '../../../src/modulos/empresas/dominio/sede';
import { sede } from './sedes-en-memoria';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const centro = sede(A, { nombre: 'Centro', rnt: '12345' });
const codigo = <T>(r: { ok: true; valor: T } | { ok: false; error: { codigo: string } }) =>
  r.ok ? 'ok' : r.error.codigo;

describe('política de sedes', () => {
  it('una sede nueva: nombre limpio, municipio de la lista y RNT opcional de solo números', () => {
    const r = validarNuevaSede({ nombre: '  Playa   Blanca ', municipioCodigo: '47001' }, [centro]);
    expect(r.ok && r.valor).toEqual({
      nombre: 'Playa Blanca',
      municipioCodigo: '47001',
      rnt: null,
    });
    const con = (d: object) =>
      codigo(validarNuevaSede({ nombre: 'Playa', municipioCodigo: '47001', ...d }, [centro]));
    expect(con({ nombre: 'x' })).toBe('sede.nombre_invalido');
    expect(con({ nombre: 'Playa‮' })).toBe('sede.nombre_invalido');
    expect(con({ municipioCodigo: '99999' })).toBe('sede.municipio_invalido');
    // Un departamento con un municipio de otro no existe.
    expect(con({ municipioCodigo: '47002' })).toBe('sede.municipio_invalido');
    expect(con({ rnt: '12a' })).toBe('sede.rnt_invalido');
    expect(con({ rnt: '12345678901' })).toBe('sede.rnt_invalido');
    expect(con({ rnt: '99' })).toBe('ok');
  });

  it('no repite nombre (sin importar mayúsculas) ni RNT, y respeta el tope contando las inactivas', () => {
    const con = (d: object, existentes = [centro]) =>
      codigo(validarNuevaSede({ nombre: 'Playa', municipioCodigo: '47001', ...d }, existentes));
    expect(con({ nombre: 'CENTRO' })).toBe('sede.nombre_repetido');
    expect(con({ rnt: '12345' })).toBe('sede.rnt_repetido');
    const llenas = Array.from({ length: MAXIMO_SEDES }, (_, i) =>
      sede(`${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, {
        nombre: `S${i}`,
        estado: i % 2 ? 'inactiva' : 'activa',
      }),
    );
    expect(con({}, llenas)).toBe('sede.tope_alcanzado');
  });

  it('editar devuelve solo lo que cambia y valida contra las demás sedes', () => {
    const playa = sede(B, { nombre: 'Playa', municipioCodigo: null });
    const todas = [centro, playa];
    const r = validarCambiosSede(
      playa,
      { nombre: 'Playa', municipioCodigo: '05001', rnt: null },
      todas,
    );
    expect(r.ok && r.valor).toEqual({ municipioCodigo: '05001' });
    expect(codigo(validarCambiosSede(playa, { nombre: 'centro' }, todas))).toBe(
      'sede.nombre_repetido',
    );
    expect(codigo(validarCambiosSede(playa, { rnt: '12345' }, todas))).toBe('sede.rnt_repetido');
    expect(codigo(validarCambiosSede(playa, { rnt: 'x' }, todas))).toBe('sede.rnt_invalido');
    expect(codigo(validarCambiosSede(playa, { nombre: '' }, todas))).toBe('sede.nombre_invalido');
    expect(codigo(validarCambiosSede(playa, { municipioCodigo: '00000' }, todas))).toBe(
      'sede.municipio_invalido',
    );
    // Su propio nombre o RNT no chocan consigo misma; quitar el RNT es un cambio.
    const propio = validarCambiosSede(centro, { nombre: 'Centro', rnt: null }, todas);
    expect(propio.ok && propio.valor).toEqual({ rnt: null });
  });

  it('nunca deja al hotel sin una sede activa; desactivar una inactiva no choca', () => {
    const playa = sede(B, { estado: 'inactiva' });
    expect(validarDesactivar(centro, [centro, playa])?.codigo).toBe('sede.ultima_activa');
    expect(validarDesactivar(centro, [centro, sede(B)])).toBeNull();
    expect(validarDesactivar(playa, [centro, playa])).toBeNull();
  });

  it('reconoce un reintento con los mismos datos', () => {
    expect(mismaSede(centro, { nombre: 'Centro', municipioCodigo: '47001', rnt: '12345' })).toBe(
      true,
    );
    expect(mismaSede(centro, { nombre: 'Centro', municipioCodigo: '47001', rnt: null })).toBe(
      false,
    );
  });
});
