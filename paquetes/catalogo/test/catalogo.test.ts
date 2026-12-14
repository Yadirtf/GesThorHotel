import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { catalogoOFallar, crearCatalogo } from '../src/catalogo.js';
import { type Modulo } from '../src/index.js';
import { MODULOS_PRUEBA, catalogoPrueba, definicion, nucleo, opcional } from './ayuda.js';

const codigoDeError = (modulos: readonly Modulo[], retirados: readonly string[] = []): string => {
  const resultado = crearCatalogo(definicion({ modulos }), retirados);
  return resultado.ok ? 'ok' : resultado.error.codigo;
};

describe('crearCatalogo', () => {
  it('acepta un catálogo válido y lo congela', () => {
    const catalogo = catalogoPrueba();
    expect(catalogo.nucleo.codigo).toBe('nucleo');
    expect(catalogo.buscar('spa')?.nombre).toBe('Módulo spa');
    expect(catalogo.buscar('no-existe')).toBeUndefined();
    expect(Object.isFrozen(catalogo)).toBe(true);
    expect(Object.isFrozen(catalogo.modulos)).toBe(true);
  });

  it('resuelve dependencias y dependientes, directos e indirectos, en el orden del catálogo', () => {
    const catalogo = catalogoPrueba();
    expect(catalogo.dependenciasDe('bar').map((m) => m.codigo)).toEqual(['servicios', 'pos']);
    expect(catalogo.dependientesDe('servicios').map((m) => m.codigo)).toEqual([
      'lavanderia',
      'pos',
      'bar',
    ]);
    expect(catalogo.dependenciasDe('spa')).toEqual([]);
    expect(catalogo.dependenciasDe('no-existe')).toEqual([]);
  });

  it.each(['2026-13-01', '2026-1-01', 'ayer', '2026-12-32'])('rechaza la versión %s', (version) => {
    const resultado = crearCatalogo(definicion({ version }));
    expect(resultado.ok || resultado.error.codigo).toBe('catalogo.version_invalida');
  });

  it.each([0, -1, 91, 1.5, Number.NaN])('rechaza %s días de prueba', (dias) => {
    const resultado = crearCatalogo(definicion({ diasMaximosPrueba: dias }));
    expect(resultado.ok || resultado.error.codigo).toBe('catalogo.dias_prueba_invalidos');
  });

  it.each(['Spa', 'spa_x', '-spa', 'spa-', 'spa--x', '1spa', ''])(
    'rechaza el código %j',
    (codigo) => {
      expect(codigoDeError([nucleo, opcional(codigo, 1_000n)])).toBe('catalogo.codigo_invalido');
    },
  );

  it('rechaza códigos repetidos y retirados', () => {
    expect(codigoDeError([nucleo, opcional('spa', 1n), opcional('spa', 2n)])).toBe(
      'catalogo.codigo_repetido',
    );
    expect(codigoDeError([nucleo, opcional('spa', 1n)], ['spa'])).toBe('catalogo.codigo_retirado');
  });

  it.each([
    ['sin núcleo', [opcional('spa', 1n)]],
    ['dos núcleos', [nucleo, { ...nucleo, codigo: 'otro' }]],
    ['núcleo con otro código', [{ ...nucleo, codigo: 'base' }]],
    ['núcleo próximamente', [{ ...nucleo, estado: 'proximamente' as const }]],
    ['núcleo con dependencias', [{ ...nucleo, dependencias: ['spa'] }, opcional('spa', 1n)]],
    ['núcleo con precio fijo', [{ ...nucleo, precio: opcional('x', 1n).precio }]],
  ])('rechaza un catálogo con %s', (_caso, modulos) => {
    expect(codigoDeError(modulos)).toBe('catalogo.nucleo_invalido');
  });

  it.each([
    ['cero', Dinero.cero()],
    ['negativo', Dinero.dePesos(-1n)],
    ['con centavos', Dinero.deCentavos(1_050n)],
  ])('rechaza un precio fijo %s', (_caso, monto) => {
    const spa: Modulo = { ...opcional('spa', 1n), precio: { forma: 'fijo', porSede: monto } };
    expect(codigoDeError([nucleo, spa])).toBe('catalogo.precio_invalido');
  });

  it('rechaza un núcleo cuyo mínimo es menor que una habitación o con centavos', () => {
    const precio = (porHabitacion: Dinero, minimoPorSede: Dinero): Modulo => ({
      ...nucleo,
      precio: { forma: 'por-habitacion', porHabitacion, minimoPorSede },
    });
    const mil = Dinero.dePesos(1_000n);
    expect(codigoDeError([precio(mil, Dinero.dePesos(999n))])).toBe('catalogo.precio_invalido');
    expect(codigoDeError([precio(Dinero.deCentavos(50n), mil)])).toBe('catalogo.precio_invalido');
    expect(codigoDeError([precio(mil, Dinero.cero())])).toBe('catalogo.precio_invalido');
    expect(codigoDeError([precio(mil, mil)])).toBe('ok');
  });

  it.each([
    ['inexistente', [nucleo, opcional('spa', 1n, ['nada'])]],
    ['del núcleo', [nucleo, opcional('spa', 1n, ['nucleo'])]],
    ['repetida', [nucleo, opcional('a', 1n), opcional('spa', 1n, ['a', 'a'])]],
    ['próximamente', [nucleo, opcional('a', 1n, [], 'proximamente'), opcional('spa', 1n, ['a'])]],
  ])('rechaza una dependencia %s', (_caso, modulos) => {
    expect(codigoDeError(modulos)).toBe('catalogo.dependencia_invalida');
  });

  it('deja que un módulo próximo dependa de otro próximo', () => {
    const modulos = [
      nucleo,
      opcional('a', 1n, [], 'proximamente'),
      opcional('b', 1n, ['a'], 'proximamente'),
    ];
    expect(codigoDeError(modulos)).toBe('ok');
  });

  it('rechaza ciclos, también indirectos y de un módulo consigo mismo', () => {
    const directo = [nucleo, opcional('a', 1n, ['b']), opcional('b', 1n, ['a'])];
    const indirecto = [
      nucleo,
      opcional('a', 1n, ['c']),
      opcional('b', 1n, ['a']),
      opcional('c', 1n, ['b']),
    ];
    expect(codigoDeError(directo)).toBe('catalogo.ciclo');
    expect(codigoDeError(indirecto)).toBe('catalogo.ciclo');
    expect(codigoDeError([nucleo, opcional('a', 1n, ['a'])])).toBe('catalogo.ciclo');
  });

  it('catalogoOFallar lanza con el mensaje del error', () => {
    expect(() => catalogoOFallar(definicion({ modulos: MODULOS_PRUEBA.slice(1) }))).toThrow(
      /un solo núcleo/,
    );
  });
});
