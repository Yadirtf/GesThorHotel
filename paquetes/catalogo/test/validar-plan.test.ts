import { describe, expect, it } from 'vitest';
import { MAXIMO_HABITACIONES, MAXIMO_SEDES } from '../src/index.js';
import { type Sedes, cotizarBase, catalogoPrueba } from './ayuda.js';

const catalogo = catalogoPrueba();

const error = (plan: Sedes) => {
  const resultado = cotizarBase(catalogo, plan);
  return resultado.ok ? null : resultado.error;
};

const unaSede = (modulos: readonly string[], habitaciones = 20): Sedes => ({
  sedes: [{ habitaciones, modulos }],
});

describe('validación del plan', () => {
  it('rechaza un plan sin sedes o con demasiadas', () => {
    expect(error({ sedes: [] })?.codigo).toBe('plan.sin_sedes');
    const sedes = Array.from({ length: MAXIMO_SEDES + 1 }, () => ({
      habitaciones: 1,
      modulos: [],
    }));
    expect(error({ sedes })?.codigo).toBe('plan.demasiadas_sedes');
    expect(error({ sedes: sedes.slice(1) })).toBeNull();
  });

  it.each([0, -3, 2.5, Number.NaN, Number.POSITIVE_INFINITY, MAXIMO_HABITACIONES + 1])(
    'rechaza %s habitaciones',
    (habitaciones) => {
      expect(error(unaSede([], habitaciones))?.codigo).toBe('plan.habitaciones_invalidas');
    },
  );

  it('acepta el máximo de habitaciones', () => {
    expect(error(unaSede([], MAXIMO_HABITACIONES))).toBeNull();
  });

  it('dice en qué sede está el problema', () => {
    const plan: Sedes = {
      sedes: [
        { habitaciones: 10, modulos: [] },
        { habitaciones: 0, modulos: [] },
      ],
    };
    expect(error(plan)?.mensaje).toContain('la sede 2');
  });

  it('rechaza un módulo desconocido sin copiar lo que mandó el cliente', () => {
    const resultado = error(unaSede(['<script>alert(1)</script>']));
    expect(resultado?.codigo).toBe('plan.modulo_desconocido');
    expect(resultado?.mensaje).not.toContain('script');
  });

  it('rechaza el núcleo en la lista, un módulo repetido y uno próximo', () => {
    expect(error(unaSede(['nucleo']))?.codigo).toBe('plan.nucleo_implicito');
    expect(error(unaSede(['spa', 'spa']))?.codigo).toBe('plan.modulo_repetido');
    expect(error(unaSede(['futuro']))?.codigo).toBe('plan.modulo_no_disponible');
  });

  it('no activa un módulo sin sus dependencias, directas ni indirectas', () => {
    const directa = error(unaSede(['lavanderia']));
    expect(directa?.codigo).toBe('plan.dependencia_faltante');
    expect(directa?.mensaje).toBe('Módulo lavanderia necesita Módulo servicios en la sede 1');
    expect(error(unaSede(['bar', 'pos']))?.codigo).toBe('plan.dependencia_faltante');
    expect(error(unaSede(['bar', 'servicios']))?.codigo).toBe('plan.dependencia_faltante');
    expect(error(unaSede(['bar', 'pos', 'servicios']))).toBeNull();
  });

  it('las dependencias se exigen en la misma sede', () => {
    const plan: Sedes = {
      sedes: [
        { habitaciones: 10, modulos: ['servicios'] },
        { habitaciones: 10, modulos: ['lavanderia'] },
      ],
    };
    expect(error(plan)?.mensaje).toContain('la sede 2');
  });
});
