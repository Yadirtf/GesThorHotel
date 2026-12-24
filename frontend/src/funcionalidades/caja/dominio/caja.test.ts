import { describe, expect, it } from 'vitest';

import { Dinero } from '@gesthor/dominio';

import { cuantosDe, SIN_BILLETES, sumaDe } from './billetes';
import type { Diferencia } from './caja';
import { conteoDe, SIN_CONTAR, sinContar } from './conteo';
import { conservar, explicar, motivosPara, seCompensan, sonIguales } from './diferencias';

const dif = (medio: Diferencia['medio'], pesos: bigint): Diferencia => ({
  medio,
  valor: Dinero.dePesos(pesos),
});

describe('contar la caja', () => {
  it('vacío no es cero', () => {
    expect(sinContar({ ...SIN_CONTAR, efectivo: '0' })).toEqual([
      ...['tarjeta', 'nequi', 'transferencia'],
    ]);
    expect(conteoDe({ ...SIN_CONTAR, efectivo: '0' }, new Set())).toBeNull();
  });
  it('lo devuelto de más va en contra', () => {
    const escrito = { efectivo: '1', tarjeta: '0', nequi: '500', transferencia: '0' };
    expect(conteoDe(escrito, new Set(['nequi']))?.nequi.aTexto()).toBe('-500.00');
  });
  it('suma billetes sin pasar por number, y sin contar no pone cero', () => {
    expect(sumaDe(SIN_BILLETES)).toBe('');
    expect(sumaDe({ cuantos: { '100000': '9999', '2000': '1' }, monedas: '350' })).toBe(
      '999902350',
    );
    expect(cuantosDe('12a34567')).toBe('1234');
  });
});

describe('lo que no cuadra', () => {
  it('ofrece solo los motivos que lo explican', () => {
    expect(motivosPara(dif('efectivo', -1n))).toContain('gasto-o-retiro');
    expect(motivosPara(dif('efectivo', 1n))).not.toContain('gasto-o-retiro');
    expect(motivosPara(dif('nequi', -1n))).toContain('por-confirmar');
    expect(motivosPara(dif('nequi', 1n))).not.toContain('por-confirmar');
  });
  it('pide todos los motivos, y conserva los de lo que sigue igual', () => {
    const antes = [dif('efectivo', -5n), dif('nequi', 2n)];
    const ahora = [dif('efectivo', -5n), dif('nequi', 3n)];
    const elegidos = { efectivo: 'otro-turno', nequi: 'otro-turno' } as const;
    expect(sonIguales(antes, ahora)).toBe(false);
    expect(sonIguales(antes, antes.slice(0, 1))).toBe(false);
    expect(conservar(elegidos, antes, ahora)).toEqual({ efectivo: 'otro-turno' });
    expect(explicar(ahora, { efectivo: 'otro-turno' })).toBeNull();
    expect(explicar(ahora, elegidos)).toHaveLength(2);
  });
  it('reconoce cuando un medio tapa justo a otro', () => {
    expect(seCompensan([dif('efectivo', -5n), dif('nequi', 5n)])).toEqual({
      ...{ falta: 'efectivo', sobra: 'nequi' },
    });
    expect(seCompensan([dif('efectivo', -5n), dif('nequi', 4n)])).toBeNull();
  });
});
