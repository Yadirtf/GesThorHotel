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
      expect(codigoDeError([nucleo, opcional(codigo)])).toBe('catalogo.codigo_invalido');
    },
  );

  it('rechaza códigos repetidos y retirados', () => {
    expect(codigoDeError([nucleo, opcional('spa'), opcional('spa')])).toBe(
      'catalogo.codigo_repetido',
    );
    expect(codigoDeError([nucleo, opcional('spa')], ['spa'])).toBe('catalogo.codigo_retirado');
  });

  it.each([
    ['sin núcleo', [opcional('spa')]],
    ['dos núcleos', [nucleo, { ...nucleo, codigo: 'otro' }]],
    ['núcleo con otro código', [{ ...nucleo, codigo: 'base' }]],
    ['núcleo próximamente', [{ ...nucleo, estado: 'proximamente' as const }]],
    ['núcleo con dependencias', [{ ...nucleo, dependencias: ['spa'] }, opcional('spa')]],
  ])('rechaza un catálogo con %s', (_caso, modulos) => {
    expect(codigoDeError(modulos)).toBe('catalogo.nucleo_invalido');
  });

  it.each([
    ['inexistente', [nucleo, opcional('spa', ['nada'])]],
    ['del núcleo', [nucleo, opcional('spa', ['nucleo'])]],
    ['repetida', [nucleo, opcional('a'), opcional('spa', ['a', 'a'])]],
    ['próximamente', [nucleo, opcional('a', [], 'proximamente'), opcional('spa', ['a'])]],
  ])('rechaza una dependencia %s', (_caso, modulos) => {
    expect(codigoDeError(modulos)).toBe('catalogo.dependencia_invalida');
  });

  it('deja que un módulo próximo dependa de otro próximo', () => {
    const modulos = [
      nucleo,
      opcional('a', [], 'proximamente'),
      opcional('b', ['a'], 'proximamente'),
    ];
    expect(codigoDeError(modulos)).toBe('ok');
  });

  it('rechaza ciclos, también indirectos y de un módulo consigo mismo', () => {
    const directo = [nucleo, opcional('a', ['b']), opcional('b', ['a'])];
    const indirecto = [nucleo, opcional('a', ['c']), opcional('b', ['a']), opcional('c', ['b'])];
    expect(codigoDeError(directo)).toBe('catalogo.ciclo');
    expect(codigoDeError(indirecto)).toBe('catalogo.ciclo');
    expect(codigoDeError([nucleo, opcional('a', ['a'])])).toBe('catalogo.ciclo');
  });

  it('catalogoOFallar lanza con el mensaje del error', () => {
    expect(() => catalogoOFallar(definicion({ modulos: MODULOS_PRUEBA.slice(1) }))).toThrow(
      /un solo núcleo/,
    );
  });
});
