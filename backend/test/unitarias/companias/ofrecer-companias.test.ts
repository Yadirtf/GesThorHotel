import { describe, expect, it } from 'vitest';
import { OfrecerCompanias } from '../../../src/modulos/companias/aplicacion/ofrecer-companias';
import type { CompaniaBreve } from '../../../src/modulos/companias/aplicacion/puertos/companias-breves';
import { CompaniasBrevesPg } from '../../../src/modulos/companias/infraestructura/companias-breves-pg';
import { quien, uuid } from './companias-en-memoria';

const una = (n: number): CompaniaBreve => ({
  companiaId: uuid(n),
  nit: '900373913-4',
  razonSocial: `Empresa ${n}`,
  archivada: false,
});

describe('elegir una compañía', () => {
  it('trae hasta 10 y dice si hay más', async () => {
    const con = (cuantas: number) =>
      new OfrecerCompanias({
        leer: () => Promise.resolve(null),
        varias: () => Promise.resolve(new Map()),
        activas: (_, __, maximo) =>
          Promise.resolve(Array.from({ length: Math.min(cuantas, maximo) }, (_v, i) => una(i))),
      }).ejecutar(quien, '');
    expect(await con(10)).toMatchObject({ hayMas: false, companias: { length: 10 } });
    expect(await con(11)).toMatchObject({ hayMas: true, companias: { length: 10 } });
  });

  it('lee el NIT con su dígito, y nada más de lo pedido', async () => {
    const fila = { ...una(1), nit: '900373913', cupo: '1.00' };
    const breves = new CompaniasBrevesPg({
      ejecutar: (_, trabajo) =>
        trabajo({ execute: () => Promise.resolve({ rows: [fila] }) } as never),
    });
    expect(await breves.leer({ empresaId: uuid(1) } as never, uuid(1))).toEqual(una(1));
    const busqueda = { nit: null, palabras: ['emp'] };
    expect(await breves.activas({ empresaId: uuid(1) } as never, busqueda, 5)).toEqual([una(1)]);
  });
});
