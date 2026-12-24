import { Dinero, type Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import {
  lineasDe,
  maximoDe,
  noAlcanza,
  perdidas,
  personasPorCotizar,
  sumaDe,
} from './lineas-grupo';
import type { Cotizacion, TipoCotizado } from './reserva';

const pesos = (n: bigint) => Dinero.dePesos(n);
const tipo = (tipoId: string, precio: bigint | null, cambio: Partial<TipoCotizado> = {}) => ({
  ...{ tipoId, nombre: tipoId, capacidad: 2, libres: 3, tramos: [], planes: [] },
  problema: precio === null ? ('sin-precio' as const) : null,
  total: precio === null ? null : pesos(precio),
  ...cambio,
});
const cotizacion = (...tipos: readonly TipoCotizado[]): Cotizacion => ({
  ...{ hoy: '2027-01-01' as Fecha, entrada: '2027-01-01' as Fecha, salida: '2027-01-02' as Fecha },
  ...{ estanciaMinima: null, planes: [], otrasFechas: [], tipos },
});
const PLAN = { planId: 'p', nombre: 'Con desayuno', noReembolsable: false, convenio: false };

describe('Lo que se elige para un grupo', () => {
  it('pregunta el precio una vez por cada número de personas', () => {
    const base = cotizacion(tipo('a', 1n), tipo('b', 2n), tipo('sola', 3n, { capacidad: 1 }));
    expect(personasPorCotizar(base, {})).toEqual([2]);
    expect(personasPorCotizar(base, { a: { cuantas: 1, personas: 1 } })).toEqual([2]);
    expect(personasPorCotizar(null, {})).toEqual([]);
  });

  it('suma solo lo elegido, y nada mientras falte un precio', () => {
    const conPlan = { planes: [{ planId: 'p', total: pesos(12n) }] };
    const base = cotizacion(tipo('a', 9n), tipo('b', 19n));
    const deDos = cotizacion(tipo('a', 10n, conPlan), tipo('b', 20n));
    const elecciones = { a: { cuantas: 3, personas: 2 } };
    const completa = lineasDe(
      new Map([
        [1, base],
        [2, deDos],
      ]),
      elecciones,
    );
    const suma = sumaDe(completa, [PLAN]);
    expect(suma?.total.aTexto()).toBe('30.00');
    expect(suma?.planes.map(({ total }) => total.aTexto())).toEqual(['36.00']);
    expect(sumaDe(lineasDe(new Map([[1, base]]), elecciones), [])).toBeNull();
    expect(sumaDe(lineasDe(new Map([[1, base]]), {}), [])).toBeNull();
    // Ese plan ya no se ofrece para lo elegido: no tiene total.
    const conB = { ...elecciones, b: { cuantas: 1, personas: 2 } };
    const lineas = lineasDe(
      new Map([
        [1, base],
        [2, deDos],
      ]),
      conB,
    );
    expect(sumaDe(lineas, [PLAN])?.planes).toEqual([]);
  });

  it('el contador llega a lo libre sin pasar de 20 entre todas', () => {
    const base = cotizacion(tipo('a', 1n, { libres: 30 }), tipo('b', 1n, { libres: 2 }));
    const elecciones = { a: { cuantas: 18, personas: 2 }, b: { cuantas: 3, personas: 2 } };
    const [a, b] = lineasDe(new Map([[1, base]]), elecciones);
    expect(a && maximoDe(a, 18)).toBe(20);
    expect(b && [noAlcanza(b), maximoDe(b, 18)]).toEqual([true, 2]);
  });

  it('lo elegido de un tipo que se llenó no se pierde en silencio', () => {
    const base = cotizacion(tipo('a', 1n, { libres: 0 }), tipo('b', 1n));
    const uno = { cuantas: 1, personas: 2 };
    expect(perdidas(base, { a: uno, b: uno, borrado: uno })).toEqual([
      { tipoId: 'a', nombre: 'a' },
      { tipoId: 'borrado', nombre: 'Una de las que elegiste' },
    ]);
  });
});
