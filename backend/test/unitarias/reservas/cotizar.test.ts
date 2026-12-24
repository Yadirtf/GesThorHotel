import { Dinero, type Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { quien, sedeEnMemoria, uuid } from './reservas-en-memoria';

type Sede = ReturnType<typeof sedeEnMemoria>;
const cotizar = async (sede: Sede, entrada: string, salida: string, personas = 2) => {
  const r = await sede.cotizar.ejecutar(quien, {
    fechas: { entrada, salida },
    personas,
    companiaId: null,
  });
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
const ocupar = (sede: Sede, habitacion: number, entrada: string, salida: string) =>
  sede.ocupaciones.push({
    habitacionId: uuid(habitacion),
    entrada: entrada as Fecha,
    salida: salida as Fecha,
  });

describe('cotizar', () => {
  it('cada tipo con sus libres, su total y por qué no se puede ofrecer; lee las tarifas una vez', async () => {
    const sede = sedeEnMemoria();
    ocupar(sede, 101, '2027-01-10', '2027-01-12');
    ocupar(sede, 102, '2027-01-11', '2027-01-12');
    const { tipos, otrasFechas } = await cotizar(sede, '2027-01-10', '2027-01-12');
    expect(tipos.map((t) => [t.nombre, t.libres, t.problema, t.total?.aTexto() ?? null])).toEqual([
      // Lleno conserva su precio: quien llama puede preguntar por otra fecha.
      ['Doble', 0, null, '360000.00'],
      ['Suite', 1, null, '800000.00'],
      ['Nueva', 1, 'sin-precio', null],
    ]);
    expect(otrasFechas).toEqual([]);
    expect(sede.estado.lecturasDeTarifas).toBe(1);
    const tres = await cotizar(sede, '2027-01-10', '2027-01-12', 3);
    expect(tres.tipos.map((t) => t.problema)).toEqual(['no-caben', null, 'no-caben']);
  });

  it('junta las noches seguidas del mismo precio', async () => {
    const sede = sedeEnMemoria();
    sede.tarifas.temporadas.push({
      temporadaId: uuid(50),
      nombre: 'Puente',
      desde: '2027-01-11' as Fecha,
      hasta: '2027-01-11' as Fecha,
      estanciaMinima: null,
      precios: [{ tipoId: uuid(1), precio: Dinero.dePesos(240_000n), porPersonas: null }],
    });
    const { tipos } = await cotizar(sede, '2027-01-09', '2027-01-13');
    expect(tipos[0]?.tramos.map((t) => [t.desde, t.noches, t.precio.aTexto()])).toEqual([
      ['2027-01-09', 2, '180000.00'],
      ['2027-01-11', 1, '240000.00'],
      ['2027-01-12', 1, '180000.00'],
    ]);
  });

  it('sin fechas cotiza esta noche, con el día del hotel y no el de Greenwich', async () => {
    const sede = sedeEnMemoria(undefined, '2026-12-23T03:00:00Z');
    const r = await sede.cotizar.ejecutar(quien, { fechas: null, personas: 2, companiaId: null });
    expect(r.ok && [r.valor.hoy, r.valor.entrada, r.valor.salida]).toEqual([
      '2026-12-22',
      '2026-12-22',
      '2026-12-23',
    ]);
  });
});

describe('otras fechas', () => {
  const llena = (entrada: string, salida: string) => {
    const sede = sedeEnMemoria();
    for (const h of [101, 102, 201]) ocupar(sede, h, entrada, salida);
    return sede;
  };

  it('si todo está lleno, las mismas noches en la fecha libre más cercana, antes y después', async () => {
    const sede = llena('2027-01-10', '2027-01-12');
    expect((await cotizar(sede, '2027-01-10', '2027-01-12')).otrasFechas).toEqual([
      { entrada: '2027-01-08', salida: '2027-01-10' },
      { entrada: '2027-01-12', salida: '2027-01-14' },
    ]);
  });

  it('nunca antes de hoy, ni en un tipo donde no caben o sin precio', async () => {
    const hoy = llena('2026-12-22', '2026-12-24');
    expect((await cotizar(hoy, '2026-12-22', '2026-12-23')).otrasFechas).toEqual([
      { entrada: '2026-12-24', salida: '2026-12-25' },
    ]);
    const sede = llena('2027-01-10', '2027-01-12');
    ocupar(sede, 201, '2026-12-01', '2027-02-28');
    expect((await cotizar(sede, '2027-01-10', '2027-01-12', 4)).otrasFechas).toEqual([]);
    expect((await cotizar(sede, '2027-01-10', '2027-01-12', 9)).otrasFechas).toEqual([]);
  });

  it('una estadía de más de 30 noches no se corre', async () => {
    const sede = llena('2027-01-10', '2027-01-12');
    expect((await cotizar(sede, '2027-01-10', '2027-02-10')).otrasFechas).toEqual([]);
  });
});
