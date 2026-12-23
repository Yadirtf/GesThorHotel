import { describe, expect, it } from 'vitest';

import type { GrupoBusqueda } from '@/compartido/dominio/grupo-busqueda';

import { resumir } from './resumen';

const FILA = { id: '1', titulo: 'Luz', detalles: [], insignia: null };
const grupo = (estado: GrupoBusqueda['estado'], cuantas = 0): GrupoBusqueda => ({
  estado,
  filas: Array.from({ length: cuantas }, (_, i) => ({ ...FILA, id: String(i) })),
  nota: null,
  reintentar: () => undefined,
});
const TODO = { huespedes: true, conPin: false };
const situacion = (texto: string, grupos: GrupoBusqueda[], quien = TODO, vigente = true) =>
  resumir(texto, vigente, grupos, quien).situacion;

describe('Resumen del buscador (#84)', () => {
  it('sin nada escrito no dice nada, y mientras llega lo nuevo no muestra lo anterior', () => {
    expect(situacion('  ', [grupo('quieto')])).toBe('vacio');
    expect(situacion('luz', [grupo('listo', 2)], TODO, false)).toBe('buscando');
    expect(situacion('luz', [grupo('cargando'), grupo('listo')])).toBe('buscando');
  });

  it('muestra lo que ya hay aunque otro grupo siga cargando, sin anunciarlo todavía', () => {
    const r = resumir('104', true, [grupo('listo', 1), grupo('cargando')], TODO);
    expect(r).toEqual({ situacion: 'resultados', anuncio: '' });
  });

  it.each([
    [1, '1 resultado'],
    [3, '3 resultados'],
  ])('anuncia cuántos encontró: %i', (cuantas, anuncio) => {
    expect(resumir('luz', true, [grupo('listo', cuantas)], TODO).anuncio).toBe(anuncio);
  });

  it('una falla no se confunde con que no haya nada', () => {
    expect(situacion('luz', [grupo('listo'), grupo('fallo')])).toBe('resultados');
    expect(situacion('luz', [grupo('muy-seguido')])).toBe('resultados');
    expect(situacion('luz', [grupo('sin-conexion'), grupo('listo')])).toBe('sin-conexion');
  });

  it.each([
    ['Lu', TODO, 'faltan-letras'],
    ['12', TODO, 'falta-numero'],
    ['Luz', { huespedes: true, conPin: true }, 'nombre-con-pin'],
    ['Luz', { huespedes: false, conPin: false }, 'falta-numero'],
  ] as const)('«%s» no alcanza y dice por qué', (texto, quien, esperada) => {
    expect(situacion(texto, [grupo('quieto')], quien)).toBe(esperada);
  });

  it('con todo respondido y vacío, no hay nada', () => {
    expect(resumir('luz', true, [grupo('listo')], TODO)).toEqual({
      situacion: 'nada',
      anuncio: 'No encontramos nada con eso',
    });
  });
});
