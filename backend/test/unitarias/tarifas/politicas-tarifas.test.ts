import { describe, expect, it } from 'vitest';
import { leerPrecio } from '../../../src/modulos/tarifas/dominio/leer-precio';
import { leerPrecios } from '../../../src/modulos/tarifas/dominio/politica-precios';
import {
  type TemporadaPedida,
  validarCambiosTemporada,
  validarTemporadaNueva,
} from '../../../src/modulos/tarifas/dominio/politica-temporadas';
import { MAXIMO_TEMPORADAS } from '../../../src/modulos/tarifas/dominio/tarifario';
import { temporada, uuid } from './tarifas-en-memoria';

const pedida = (cambios: Partial<TemporadaPedida> = {}): TemporadaPedida => ({
  temporadaId: uuid(50),
  nombre: ' Fin  de año ',
  desde: '2026-12-15',
  hasta: '2027-01-15',
  precios: [{ tipoId: uuid(1), precio: '180000' }],
  ...cambios,
});
const crear = (
  cambios: Partial<TemporadaPedida>,
  actuales = [temporada(10, '2026-06-15', '2026-07-15')],
) => {
  const r = validarTemporadaNueva(pedida(cambios), actuales, []);
  return r.ok ? (r.valor.repetida ? 'repetida' : 'nueva') : r.error.codigo;
};

describe('precios', () => {
  it('pesos enteros entre mil y cien millones', () => {
    for (const bueno of ['1000', '180000', '180000.00', '100000000']) {
      expect(leerPrecio(bueno), bueno).not.toBeNull();
    }
    for (const malo of [
      '999',
      '100000001',
      '180',
      '0',
      '-180000',
      '180000.50',
      '180.000',
      '1e5',
      '',
      ' ',
      '١٨٠٠٠٠',
    ]) {
      expect(leerPrecio(malo), malo).toBeNull();
    }
  });

  it('marca todos los malos y no acepta tipos repetidos ni listas vacías', () => {
    const lista = ['5', '180000', 'x'].map((precio, i) => ({ tipoId: uuid(i), precio }));
    expect(leerPrecios(lista)).toMatchObject({
      ok: false,
      error: { campos: ['0.precio', '2.precio'] },
    });
    const repetido = [1, 1].map((n) => ({ tipoId: uuid(n), precio: '180000' }));
    for (const mala of [repetido, []]) {
      expect(leerPrecios(mala)).toMatchObject({ error: { codigo: 'tarifa.precios_invalidos' } });
    }
  });
});

describe('temporadas', () => {
  it('guarda el nombre limpio y reconoce el reintento', () => {
    const r = validarTemporadaNueva(pedida(), [], []);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor.temporada.nombre).toBe('Fin de año');
    const ya = [r.valor.temporada];
    expect(crear({}, ya)).toBe('repetida');
    expect(crear({ hasta: '2027-01-14' }, ya)).toBe('temporada.id_en_uso');
    expect(crear({ precios: [{ tipoId: uuid(1), precio: '190000' }] }, ya)).toBe(
      'temporada.id_en_uso',
    );
  });

  it('seguidas sí, compartir una noche no', () => {
    expect(crear({ desde: '2026-07-16', hasta: '2026-07-20' })).toBe('nueva');
    expect(crear({ desde: '2026-06-01', hasta: '2026-06-14' })).toBe('nueva');
    for (const [desde, hasta] of [
      ['2026-07-15', '2026-07-20'],
      ['2026-06-01', '2026-06-15'],
      ['2026-06-20', '2026-06-21'],
      ['2026-06-01', '2026-08-01'],
    ] as const) {
      expect(crear({ desde, hasta }), desde).toBe('temporada.cruzada');
    }
  });

  it('rechaza nombre, fechas y precios que no sirven', () => {
    expect(crear({ nombre: 'x' })).toBe('temporada.nombre_invalido');
    for (const [desde, hasta] of [
      ['2027-01-15', '2026-12-15'],
      ['2027-02-29', '2027-03-01'],
      ['2027-01-01', '2028-01-02'],
      ['2019-12-31', '2020-01-02'],
      ['2100-12-31', '2101-01-01'],
      ['infinity', 'infinity'],
    ] as const) {
      expect(crear({ desde, hasta }), desde).toBe('temporada.fechas_invalidas');
    }
    expect(crear({ desde: '2027-01-01', hasta: '2028-01-01' })).toBe('nueva');
    for (const precios of [[], [{ tipoId: uuid(1), precio: null }]]) {
      expect(crear({ precios })).toBe('temporada.vacia');
      expect(crear({ precios, estanciaMinima: 2 })).toBe('nueva');
    }
  });

  it('tiene tope, y el reintento de la última no choca con él', () => {
    const llenas = Array.from({ length: MAXIMO_TEMPORADAS }, (_, i) => {
      const dia = `${2030 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`;
      return temporada(100 + i, dia, dia);
    });
    expect(crear({}, llenas)).toBe('temporada.tope_alcanzado');
    const ultima = validarTemporadaNueva(pedida(), llenas.slice(1), []);
    if (!ultima.ok) throw new Error(ultima.error.codigo);
    expect(crear({}, [...llenas.slice(1), ultima.valor.temporada])).toBe('repetida');
  });
});

describe('cambiar una temporada', () => {
  const previa = temporada(10, '2026-06-15', '2026-07-15');
  const otra = temporada(11, '2026-08-01', '2026-08-10');
  const cambiar = (pedidos: Parameters<typeof validarCambiosTemporada>[1], de = previa) =>
    validarCambiosTemporada(de, pedidos, [de, otra], []);

  it('no choca consigo misma y dice solo lo que cambió', () => {
    const r = cambiar({ nombre: previa.nombre, hasta: '2026-07-31' });
    expect(r.ok && r.valor.campos).toEqual(['hasta']);
    expect(cambiar({ hasta: '2026-08-01' })).toMatchObject({
      error: { codigo: 'temporada.cruzada' },
    });
  });

  it('agrega y quita precios, pero no el último', () => {
    const r = cambiar({
      precios: [
        { tipoId: uuid(1), precio: null },
        { tipoId: uuid(2), precio: '250000' },
      ],
    });
    expect(r.ok && r.valor.temporada.precios.map((p) => p.tipoId)).toEqual([uuid(2)]);
    expect(cambiar({ precios: [{ tipoId: uuid(1), precio: null }] })).toMatchObject({
      error: { codigo: 'temporada.vacia' },
    });
  });

  it('si quedó sin precios porque se eliminó su tipo, se puede renombrar', () => {
    expect(cambiar({ nombre: 'Otra' }, { ...previa, precios: [] }).ok).toBe(true);
  });
});
