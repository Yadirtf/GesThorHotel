import { describe, expect, it } from 'vitest';
import { palabrasDeNombre } from '../../../src/modulos/huespedes/dominio/palabras-de-nombre';
import { codigo, conAna, hotel, pedido, recepcion } from './hotel-con-ana';

describe('palabras de un nombre', () => {
  it('separa por espacios y signos, y exige una de tres letras', () => {
    expect(palabrasDeNombre("  María  O'Neil-Ruiz ")).toEqual(['María', 'O', 'Neil', 'Ruiz']);
    expect(palabrasDeNombre('de la Paz')).toEqual(['de', 'la', 'Paz']);
    expect(palabrasDeNombre('María de los Ángeles de la Cruz')).toHaveLength(7);
    expect(palabrasDeNombre('Ñañ')).toEqual(['Ñañ']);
    expect(palabrasDeNombre('Ma\u0301r')).toEqual(['Már']);
  });

  it('lo que no alcanza o no es un nombre no se busca', () => {
    for (const texto of [
      '',
      '  ',
      'an',
      'a b c',
      '%%%',
      '___',
      'ana1',
      '1082345678',
      'a b c d e f g h i j k l mmm',
      'm\u0301\u0301\u0301',
    ]) {
      expect(palabrasDeNombre(texto), texto).toBeNull();
    }
  });
});

describe('buscar huéspedes por nombre', () => {
  it('encuentra por el comienzo de nombres y apellidos, con el documento y el celular ocultos', async () => {
    const { h, id } = await conAna();
    const r = await h.porNombre.ejecutar(recepcion, 'pér ana');
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor).toMatchObject({
      hayMas: false,
      huespedes: [{ huespedId: id, documento: { terminaEn: '5678' } }],
    });
    expect(codigo(await h.porNombre.ejecutar(recepcion, 'an'))).toBe('huesped.nombre_invalido');
  });

  it('devuelve diez y dice que hay más; quien retiró su autorización no aparece', async () => {
    const h = await hotel();
    const fichas = Array.from({ length: 11 }, () => pedido({ documento: null }));
    for (const f of fichas) await h.registrar.ejecutar(recepcion, f);
    const buscar = async () => {
      const r = await h.porNombre.ejecutar(recepcion, 'ana');
      return r.ok ? [r.valor.huespedes.length, r.valor.hayMas] : r.error.codigo;
    };
    expect(await buscar()).toEqual([10, true]);
    await h.autorizacion.ejecutar(recepcion, fichas[0]!.huespedId, {
      decision: 'revocada',
      canal: 'presencial',
    });
    expect(await buscar()).toEqual([10, false]);
  });
});
