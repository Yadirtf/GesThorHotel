import { describe, expect, it } from 'vitest';
import {
  esDeTransaccion,
  leerEvento,
  textoFirmado,
  transaccionDe,
} from '../../src/dominio/evento.js';
import { eventoDeWompi, TX } from './apoyo.js';

const leido = (cambios?: Parameters<typeof eventoDeWompi>[0]) => {
  const evento = leerEvento(eventoDeWompi(cambios));
  if (!evento) throw new Error('No se leyó');
  return evento;
};
const con = (cambios: object): string =>
  JSON.stringify({ ...(JSON.parse(eventoDeWompi()) as object), ...cambios });
const checksum = 'a'.repeat(64);

describe('leer un evento', () => {
  it('arma el texto que Wompi firma, en el orden que dice el evento', () => {
    expect(textoFirmado(leido())).toBe(`${TX}APPROVED44900001530291411`);
    const properties = ['transaction.amount_in_cents', 'transaction.id'];
    expect(textoFirmado(leido({ properties }))).toBe(`4490000${TX}1530291411`);
  });

  it.each([
    'no es json',
    'null',
    '[]',
    con({ event: 7 }),
    con({ timestamp: '1530291411' }),
    con({ timestamp: 1.5 }),
    con({ signature: null }),
    con({ signature: { properties: 'transaction.id', checksum } }),
    con({ signature: { properties: [1], checksum } }),
    con({ signature: { properties: Array(21).fill('transaction.id'), checksum } }),
    con({ signature: { properties: [], checksum: 'corto' } }),
  ])('rechaza %s', (texto) => {
    expect(leerEvento(texto)).toBeNull();
  });

  it.each([
    [[]],
    [['transaction.no_existe']],
    [['transaction']],
    [['__proto__.constructor.name']],
    [['transaction.id.length']],
  ])('no arma texto con las propiedades %j', (properties) => {
    expect(textoFirmado(leido({ properties }))).toBeNull();
  });

  it('no pega valores enormes', () => {
    expect(textoFirmado(leido({ transaction: { status: 'x'.repeat(256) } }))).toBeNull();
  });

  it('solo da la transacción si la firma la cubre', () => {
    expect(transaccionDe(leido())).toBe(TX);
    expect(esDeTransaccion(leido())).toBe(true);
    expect(esDeTransaccion(leido({ event: 'nequi_token.updated' }))).toBe(false);
    expect(transaccionDe(leido({ properties: ['transaction.status'] }))).toBeNull();
    expect(transaccionDe(leido({ transaction: { id: '../../otra' } }))).toBeNull();
    expect(transaccionDe(leido({ transaction: { id: 12 } }))).toBeNull();
  });
});
