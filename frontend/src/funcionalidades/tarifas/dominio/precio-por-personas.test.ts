import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { ajustarACapacidad, precioPara, type PrecioNoche, tramosDe } from './precio-por-personas';
import { leerEscrito, leerPreciosEscritos } from './precios-escritos';
import type { PrecioDeTipo, PrecioEscrito } from './tarifas';

const pesos = (n: number) => Dinero.dePesos(BigInt(n));
/** En miles: principal, una sola, incluidas y adicional. */
const noche = (
  principal: number,
  una: number | null = null,
  incluidas = 2,
  adicional: number | null = null,
): PrecioNoche => ({
  precio: pesos(principal * 1000),
  porPersonas:
    una === null && adicional === null
      ? null
      : {
          una: una === null ? null : pesos(una * 1000),
          adicional: adicional === null ? null : { incluidas, precio: pesos(adicional * 1000) },
        },
});
const miles = (d: Dinero) => Number(d.centavos / 100_000n);
const cobra = (n: PrecioNoche, hasta: number) =>
  Array.from({ length: hasta }, (_, i) => miles(precioPara(i + 1, n)));

describe('precio según las personas', () => {
  // 1, 2, 3, 4 y 20 personas. Los mismos casos que prueba la API: si una de las dos cuentas cambia, se nota.
  it.each<[string, PrecioNoche, number[]]>([
    ['fijo', noche(120), [120, 120, 120, 120, 120]],
    ['una y pareja', noche(120, 90), [90, 120, 120, 120, 120]],
    ['pareja y adicional', noche(120, null, 2, 40), [120, 120, 160, 200, 840]],
    ['una, pareja y adicional', noche(120, 90, 2, 40), [90, 120, 160, 200, 840]],
    ['familiar hasta 4', noche(250, null, 4, 50), [250, 250, 250, 250, 1050]],
    ['por persona', noche(50, null, 1, 50), [50, 100, 150, 200, 1000]],
  ])('%s', (_, n, esperado) => {
    expect([1, 2, 3, 4, 20].map((p) => miles(precioPara(p, n)))).toEqual(esperado);
  });

  it('junta los que valen igual', () => {
    const tramos = tramosDe(noche(120, 90, 3, 40), 5).map((t) => [t.desde, t.hasta]);
    expect(tramos).toEqual([
      [1, 1],
      [2, 3],
      [4, 4],
      [5, 5],
    ]);
  });

  it('si el tipo se achicó, los campos cambian pero el cobro no', () => {
    for (const n of [
      noche(120),
      noche(120, 90, 2, 40),
      noche(50, null, 1, 50),
      noche(120, null, 4, 40),
      noche(120, 90, 4, 40),
    ]) {
      for (const capacidad of [1, 2, 3, 4, 6]) {
        const ajustado = ajustarACapacidad(n, capacidad);
        expect(cobra(ajustado, capacidad)).toEqual(cobra(n, capacidad));
        const { adicional } = ajustado.porPersonas ?? {};
        if (adicional) expect(adicional.incluidas).toBeLessThan(capacidad);
      }
    }
  });
});

const escrito = (cambios: Partial<PrecioEscrito> = {}): PrecioEscrito => ({
  capacidad: 4,
  precio: '120000',
  segunPersonas: true,
  incluidas: 2,
  una: '',
  adicional: '',
  normal: { una: '', adicional: '' },
  ...cambios,
});

describe('leer lo escrito', () => {
  it('lo oculto no cuenta y una sola igual al principal es fijo', () => {
    const fijo = noche(120);
    expect(leerEscrito(escrito({ segunPersonas: false, una: '5' }))).toEqual({
      noche: fijo,
      errores: {},
    });
    expect(leerEscrito(escrito({ incluidas: 1, una: '5', adicional: '0' }))).toEqual({
      noche: fijo,
      errores: {},
    });
    expect(leerEscrito(escrito({ capacidad: 2, una: '120000', adicional: '5' }))).toEqual({
      noche: fijo,
      errores: {},
    });
    expect(leerEscrito(escrito({ una: '120000' })).noche).toEqual(fijo);
  });

  it('dice qué está mal en cada campo', () => {
    const { errores } = leerEscrito(escrito({ precio: '', una: '90', adicional: '100000001' }));
    expect(errores).toEqual({
      '': 'Escribe el precio para 2 personas.',
      '.una': 'Escribe el valor completo, con los miles: $ 30.000, no 30.',
      '.adicional': 'Este valor va hasta $ 100.000.000.',
    });
    expect(leerEscrito(escrito({ una: '130000' })).errores['.una']).toMatch(
      /^Una sola persona no puede pagar más que 2 \(\$\s120\.000\)\.$/,
    );
  });

  it('solo dice «fijo» si lo que regía cambiaba según las personas', () => {
    const de = (n: PrecioNoche): PrecioDeTipo => ({ tipoId: 't', ...n });
    const enviar = (previo: PrecioNoche | null, base: PrecioNoche, e: PrecioEscrito) => {
      const r = leerPreciosEscritos(previo ? [de(previo)] : [], { t: e }, { base: [de(base)] });
      if (!r.ok) throw new Error('no se entendió');
      return r.valor.cambios;
    };
    const fijo = escrito({ segunPersonas: false, precio: '130000' });
    expect(enviar(null, noche(120), fijo)).toEqual([{ tipoId: 't', precio: pesos(130_000) }]);
    expect(enviar(null, noche(120, 90), fijo)).toEqual([de(noche(130))]);
    expect(enviar(noche(120, 90), noche(100), fijo)).toEqual([de(noche(130))]);
    expect(enviar(noche(110), noche(120, 90), fijo)).toEqual([
      { tipoId: 't', precio: pesos(130_000) },
    ]);
    expect(enviar(noche(120, 90), noche(100), escrito({ una: '90000' }))).toEqual([]);
  });
});
