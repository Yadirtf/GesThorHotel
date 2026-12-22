import { describe, expect, it } from 'vitest';
import {
  type Inventario,
  MAXIMO_HABITACIONES,
  MAXIMO_LOTE,
} from '../../../src/modulos/habitaciones/dominio/inventario';
import {
  type Lote,
  validarCambiosHabitacion,
  validarLote,
} from '../../../src/modulos/habitaciones/dominio/politica-habitaciones';
import { habitacion, piso, tipo, uuid } from './inventario-en-memoria';

const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const serie = <T>(n: number, crear: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => crear(i + 1));

describe('lote de habitaciones', () => {
  const sede: Inventario = { pisos: [piso(50)], tipos: [tipo(1)], habitaciones: [] };
  const lote = (numeros: string[], cambios: Partial<Lote> = {}): Lote => ({
    tipoId: uuid(1),
    piso: { pisoId: uuid(50) },
    habitaciones: numeros.map((numero, i) => ({ habitacionId: uuid(1000 + i), numero })),
    ...cambios,
  });
  const rango = (n: number) => serie(n, (i) => String(100 + i));
  const probar = (l: Lote, actual = sede) => {
    const r = validarLote(l, actual);
    return r.ok ? 'ok' : [r.error.codigo, r.error.filas];
  };

  it('entre 1 y 50 habitaciones, sin repetir el id', () => {
    expect(probar(lote([]))).toEqual(['habitacion.lote_invalido', undefined]);
    expect(probar(lote(['1']))).toBe('ok');
    expect(probar(lote(rango(MAXIMO_LOTE)))).toBe('ok');
    expect(probar(lote(rango(MAXIMO_LOTE + 1)))).toEqual(['habitacion.lote_invalido', undefined]);
    const mismoId = { habitacionId: uuid(1), numero: '1' };
    expect(probar(lote([], { habitaciones: [mismoId, { ...mismoId, numero: '2' }] }))).toEqual([
      'habitacion.lote_invalido',
      undefined,
    ]);
  });

  it('marca todas las filas malas, también las repetidas entre sí', () => {
    expect(probar(lote(['1', '?', '3', '']))).toEqual(['habitacion.numero_invalido', [1, 3]]);
    const conA1 = { ...sede, habitaciones: [habitacion(1, { numero: 'A1' })] };
    expect(probar(lote(['a1', '2', '3', ' 2 ']), conA1)).toEqual([
      'habitacion.numero_repetido',
      [0, 3],
    ]);
  });

  it('el tipo y el piso deben ser de la sede; un piso nuevo no reusa un id', () => {
    expect(probar(lote(['1'], { tipoId: uuid(9) }))).toEqual([
      'habitacion.tipo_invalido',
      undefined,
    ]);
    expect(probar(lote(['1'], { piso: { pisoId: uuid(9) } }))).toEqual([
      'habitacion.piso_invalido',
      undefined,
    ]);
    expect(probar(lote(['1'], { piso: { pisoId: uuid(50), nombre: 'Otro' } }))).toEqual([
      'piso.id_en_uso',
      undefined,
    ]);
    expect(probar(lote(['1'], { piso: { pisoId: uuid(51), nombre: 'piso 50' } }))).toEqual([
      'piso.nombre_repetido',
      undefined,
    ]);
    const nuevo = validarLote(
      lote(['1'], { piso: { pisoId: uuid(51), nombre: ' Piso 51 ' } }),
      sede,
    );
    expect(nuevo.ok && nuevo.valor.pisoNuevo).toEqual(piso(51));
    expect(probar(lote(['1'], { piso: null }))).toBe('ok');
  });

  it('el tope cuenta las que ya hay', () => {
    const casi = { ...sede, habitaciones: serie(MAXIMO_HABITACIONES - 1, (n) => habitacion(n)) };
    expect(probar(lote(['x1']), casi)).toBe('ok');
    expect(probar(lote(['x1', 'x2']), casi)).toEqual(['habitacion.tope_alcanzado', undefined]);
  });

  it('un reintento completo se reconoce aun con el piso ya creado; uno a medias, no', () => {
    const l = lote(['1', '2'], { piso: { pisoId: uuid(51), nombre: 'Piso 51' } });
    const primera = validarLote(l, sede);
    if (!primera.ok) throw new Error(primera.error.codigo);
    const creadas = primera.valor.habitaciones;
    const despues = { ...sede, pisos: [...sede.pisos, piso(51)], habitaciones: creadas };
    const otraVez = validarLote(l, { ...despues, habitaciones: [...creadas].reverse() });
    expect(otraVez.ok && otraVez.valor).toMatchObject({ repetido: true, habitaciones: creadas });
    expect(probar(l, { ...despues, habitaciones: creadas.slice(1) })).toEqual([
      'habitacion.id_en_uso',
      undefined,
    ]);
    const otroNombre = { ...l, piso: { pisoId: uuid(51), nombre: 'Sótano' } };
    expect(probar(otroNombre, despues)).toEqual(['habitacion.id_en_uso', undefined]);
    expect(probar({ ...l, tipoId: uuid(9) }, despues)).toEqual(['habitacion.id_en_uso', undefined]);
  });

  it('editar: solo cuenta lo que cambia y no choca consigo misma', () => {
    const previa = habitacion(1, { numero: 'A1' });
    const actual = { ...sede, habitaciones: [previa, habitacion(2)] };
    const igual = validarCambiosHabitacion(previa, { numero: 'a1' }, actual);
    expect(igual.ok && igual.valor.campos).toEqual([]);
    const mover = validarCambiosHabitacion(previa, { pisoId: uuid(50) }, actual);
    expect(mover.ok && mover.valor.campos).toEqual(['pisoId']);
    for (const [cambios, esperado] of [
      [{ numero: '2' }, 'habitacion.numero_repetido'],
      [{ numero: '*' }, 'habitacion.numero_invalido'],
      [{ tipoId: uuid(9) }, 'habitacion.tipo_invalido'],
      [{ pisoId: uuid(9) }, 'habitacion.piso_invalido'],
    ] as const) {
      expect(codigo(validarCambiosHabitacion(previa, cambios, actual))).toBe(esperado);
    }
  });
});
