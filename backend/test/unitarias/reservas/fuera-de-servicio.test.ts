import { describe, expect, it } from 'vitest';
import { quien, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Hoy es 22 de diciembre de 2026. Una habitación fuera de servicio (#81) no se vende hoy; desde mañana sí. */
const cotizar = async (sede: ReturnType<typeof sedeEnMemoria>, entrada: string, salida: string) => {
  const r = await sede.cotizar.ejecutar(quien, {
    fechas: { entrada, salida },
    personas: 2,
    companiaId: null,
  });
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
const libres = async (sede: ReturnType<typeof sedeEnMemoria>, entrada: string, salida: string) =>
  (await cotizar(sede, entrada, salida)).tipos.find((t) => t.tipoId === uuid(1))?.libres;

describe('vender con habitaciones fuera de servicio', () => {
  it.each([
    ['2026-12-21', '2026-12-22', 1],
    ['2026-12-22', '2026-12-23', 1],
    ['2026-12-22', '2027-01-05', 1],
    ['2026-12-23', '2026-12-24', 2],
  ])('del %s al %s quedan %i', async (entrada, salida, quedan) => {
    const sede = sedeEnMemoria();
    sede.cerradas.push(uuid(101));
    expect(await libres(sede, entrada, salida)).toBe(quedan);
  });

  it('con todo el tipo cerrado sale en 0, y ofrece desde mañana', async () => {
    const sede = sedeEnMemoria();
    sede.cerradas.push(uuid(101), uuid(102), uuid(201), uuid(301));
    const { tipos, otrasFechas } = await cotizar(sede, '2026-12-22', '2026-12-23');
    expect(tipos.map((t) => t.libres)).toEqual([0, 0, 0]);
    expect(otrasFechas).toEqual([{ entrada: '2026-12-23', salida: '2026-12-24' }]);
  });

  it('al vender hoy se asigna otra; sin otra, está agotada', async () => {
    const sede = sedeEnMemoria();
    sede.cerradas.push(uuid(101));
    const vender = (n: number) =>
      sede.crear.ejecutar(quien, {
        ...{
          reservaId: uuid(n),
          tipoId: uuid(1),
          personas: 2,
          huespedId: null,
          planId: null,
          companiaId: null,
          habitacionId: null,
        },
        ...{ entrada: '2026-12-22', salida: '2026-12-23', totalVisto: '180000.00' },
      });
    expect((await vender(1)).ok).toBe(true);
    expect(sede.ocupaciones[0]?.habitacionId).toBe(uuid(102));
    expect(await vender(2)).toMatchObject({ error: { codigo: 'disponibilidad.agotada' } });
  });
});
