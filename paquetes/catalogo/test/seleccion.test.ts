import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { agregarModulo, arrastraAlQuitar, cotizarPlan, quitarModulo } from '../src/index.js';
import { catalogoPrueba } from './ayuda.js';

const catalogo = catalogoPrueba();

describe('selección de módulos sin fricción', () => {
  it('encender un módulo enciende lo que necesita, en el orden del catálogo', () => {
    expect(agregarModulo(catalogo, [], 'bar')).toEqual(['servicios', 'pos', 'bar']);
    expect(agregarModulo(catalogo, ['spa'], 'lavanderia')).toEqual([
      'servicios',
      'lavanderia',
      'spa',
    ]);
  });

  it('ignora el núcleo, los próximos, los desconocidos y los repetidos', () => {
    expect(agregarModulo(catalogo, ['spa'], 'nucleo')).toEqual(['spa']);
    expect(agregarModulo(catalogo, ['spa'], 'futuro')).toEqual(['spa']);
    expect(agregarModulo(catalogo, ['spa', 'nada', 'spa'], 'nada')).toEqual(['spa']);
  });

  it('apagar un módulo apaga lo que depende de él', () => {
    const todo = ['servicios', 'lavanderia', 'pos', 'bar', 'spa'];
    expect(quitarModulo(catalogo, todo, 'servicios')).toEqual(['spa']);
    expect(quitarModulo(catalogo, todo, 'pos')).toEqual(['servicios', 'lavanderia', 'spa']);
    expect(quitarModulo(catalogo, todo, 'nada')).toEqual(todo);
  });

  it('avisa qué se apagaría junto, solo entre lo elegido', () => {
    expect(arrastraAlQuitar(catalogo, ['servicios', 'pos', 'spa'], 'servicios')).toEqual(['pos']);
    expect(arrastraAlQuitar(catalogo, ['spa'], 'spa')).toEqual([]);
  });

  it('cualquier secuencia de encender y apagar deja un plan válido', () => {
    const codigos = ['servicios', 'lavanderia', 'pos', 'bar', 'spa', 'futuro', 'nucleo', 'x'];
    const accion = fc.record({ encender: fc.boolean(), codigo: fc.constantFrom(...codigos) });
    fc.assert(
      fc.property(fc.array(accion, { maxLength: 30 }), (acciones) => {
        const seleccion = acciones.reduce<readonly string[]>(
          (sel, a) =>
            a.encender
              ? agregarModulo(catalogo, sel, a.codigo)
              : quitarModulo(catalogo, sel, a.codigo),
          [],
        );
        expect(cotizarPlan(catalogo, { sedes: [{ habitaciones: 5, modulos: seleccion }] }).ok).toBe(
          true,
        );
      }),
    );
  });
});
