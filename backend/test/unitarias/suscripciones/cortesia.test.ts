import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { PeticionCortesia } from '../../../src/modulos/suscripciones/dominio/cortesia';
import { validarEncender } from '../../../src/modulos/suscripciones/dominio/encender';
import {
  finDeCortesia,
  type Movimiento,
} from '../../../src/modulos/suscripciones/dominio/movimiento';
import { CATALOGO_ABIERTO, dia, otorgar, revocar } from './derechos-en-memoria';

const pedir = (cambios: Partial<PeticionCortesia> = {}): PeticionCortesia => ({
  modulos: ['servicios'],
  origen: 'regalo',
  motivo: 'Feria hotelera',
  dias: 15,
  solicitudId: randomUUID(),
  ...cambios,
});
const dar = (
  peticion: PeticionCortesia,
  movimientos: readonly Movimiento[] = [],
  ahora = dia('2026-01-10'),
) => validarEncender(peticion, { movimientos, ahora }, CATALOGO_ABIERTO);
const codigo = (...args: Parameters<typeof dar>) => {
  const r = dar(...args);
  return r.ok ? r.valor.length : r.error.codigo;
};

describe('hasta cuándo va una cortesía', () => {
  it.each([
    // Cuenta el día de hoy en Colombia y termina a medianoche, sin importar la hora en que se dio.
    ['2026-01-10T05:00:00.000Z', 1, '2026-01-11T05:00:00.000Z'],
    ['2026-01-11T04:59:59.999Z', 1, '2026-01-11T05:00:00.000Z'],
    ['2026-01-10T15:00:00.000Z', 30, '2026-02-09T05:00:00.000Z'],
    ['2026-02-20T15:00:00.000Z', 15, '2026-03-07T05:00:00.000Z'],
  ])('dada el %s por %i días, termina el %s', (ahora, dias, fin) => {
    expect(finDeCortesia(new Date(ahora), dias).toISOString()).toBe(fin);
  });

  it.each([1.5, NaN, -1, 0])('%s días no sirve', (dias) => {
    expect(codigo(pedir({ dias }))).toBe('derecho.vigencia_invalida');
  });
});

describe('repetir la misma solicitud', () => {
  const peticion = pedir({ modulos: ['servicios', 'lavanderia'] });
  const primera = dar(peticion);
  const dados = primera.ok ? primera.valor : [];

  it('no da el módulo dos veces, aunque pase el tiempo o se haya apagado', () => {
    expect(dados).toHaveLength(2);
    expect(codigo(peticion, dados, dia('2026-01-12'))).toBe(0);
    expect(codigo(peticion, [...dados, revocar('lavanderia', '2026-01-11', 'regalo')])).toBe(0);
  });

  it.each([
    ['otros días', { dias: 7 }],
    ['otro origen', { origen: 'prueba' as const }],
    ['otro módulo', { modulos: ['mantenimiento'] }],
    ['un módulo de más', { modulos: ['servicios', 'lavanderia', 'mantenimiento'] }],
  ])('con %s es un conflicto', (_caso, cambios) => {
    expect(codigo({ ...peticion, ...cambios }, dados)).toBe('derecho.solicitud_en_conflicto');
  });
});

describe('lo que se saltó por estar pagado', () => {
  const pagado = otorgar('servicios', '2026-01-01', null);
  const peticion = pedir({ modulos: ['servicios', 'lavanderia'] });
  const r = dar(peticion, [pagado]);
  const despues = [pagado, ...(r.ok ? r.valor : [])];

  it('no vuelve un conflicto al reintento, ni si después se apagó', () => {
    expect(codigo(peticion, despues)).toBe(0);
    const apagado = revocar('servicios', '2026-01-10', 'suscripcion');
    expect(codigo(peticion, [...despues, apagado], dia('2026-01-12'))).toBe(0);
  });
});

it.each(['Quiere\u0000probarlo', 'Quiere \ud800'])(
  'un motivo que la base no guarda: %j',
  (motivo) => {
    expect(codigo(pedir({ motivo }))).toBe('derecho.motivo_invalido');
  },
);

it('los módulos van siempre en el mismo orden', () => {
  const r = dar(pedir({ modulos: ['servicios', 'lavanderia'] }));
  expect(r.ok && r.valor.map((m) => m.modulo)).toEqual(['lavanderia', 'servicios']);
});

describe('límites de lo gratis', () => {
  it('una prueba no se repite, ni después de vencer o de apagarla', () => {
    const vieja = otorgar('servicios', '2025-06-01', '2025-06-16', 'prueba');
    expect(codigo(pedir({ origen: 'prueba' }), [vieja])).toBe('derecho.prueba_ya_usada');
    expect(
      codigo(pedir({ origen: 'prueba' }), [vieja, revocar('servicios', '2025-06-01', 'prueba')]),
    ).toBe('derecho.prueba_ya_usada');
    expect(codigo(pedir(), [vieja])).toBe(1);
  });

  it('hasta 60 días gratis por módulo y sede, sumando pruebas y regalos', () => {
    const ahora = new Date('2026-01-10T05:00:00Z');
    const de = (desde: string, hasta: string, origen: 'prueba' | 'regalo') =>
      otorgar('servicios', desde, hasta, origen);
    const treinta = de('2025-06-01', '2025-07-01', 'prueba');
    const veinte = de('2025-08-01', '2025-08-21', 'regalo');
    expect(codigo(pedir({ dias: 30 }), [treinta], ahora)).toBe(1);
    expect(codigo(pedir({ dias: 10 }), [treinta, veinte], ahora)).toBe(1);
    expect(codigo(pedir({ dias: 11 }), [treinta, veinte], ahora)).toBe('derecho.tope_acumulado');
  });

  it('lo encimado cuenta una vez, lo cortado no cuenta y lo pagado tampoco', () => {
    const ahora = new Date('2026-01-10T05:00:00Z');
    const encimados = [
      otorgar('servicios', '2025-06-01', '2025-07-01', 'prueba'),
      otorgar('servicios', '2025-06-01', '2025-07-01', 'regalo'),
      otorgar('servicios', '2025-01-01', '2025-05-01'),
    ];
    expect(codigo(pedir({ dias: 30 }), encimados, ahora)).toBe(1);
    const cortado = [
      ...encimados,
      otorgar('servicios', '2025-09-01', '2025-10-01', 'regalo'),
      revocar('servicios', '2025-09-01', 'regalo'),
    ];
    expect(codigo(pedir({ dias: 30 }), cortado, ahora)).toBe(1);
  });

  it('con una dependencia ya pagada solo da lo que falta', () => {
    const r = dar(pedir({ modulos: ['servicios', 'lavanderia'] }), [
      otorgar('servicios', '2026-01-01', null),
    ]);
    expect(r.ok && r.valor.map((m) => m.modulo)).toEqual(['lavanderia']);
  });

  it('sin su dependencia no se da', () => {
    expect(codigo(pedir({ modulos: ['lavanderia'] }))).toBe('derecho.dependencia_faltante');
  });
});
