import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { Calendario } from '../../../src/modulos/reservas/aplicacion/consultar-calendario';
import { calendarioEnMemoria, estadia, habitacion } from './calendario-en-memoria';
import { ANA, ANDINOS, quien, RETIRADO, uuid } from './reservas-en-memoria';

const AHORA = '2026-12-22T15:00:00Z';
const ver = async (
  sede: ReturnType<typeof calendarioEnMemoria>,
  desde: string | null = null,
  noches = 14,
  conPin = false,
) => {
  const r = await sede.consultar.ejecutar(quien, { desde, noches }, conPin);
  if (!r.ok) return typeof r.error === 'string' ? r.error : r.error.codigo;
  return r.valor;
};
const vacia = () => calendarioEnMemoria([habitacion(101)], [], AHORA);

describe('calendario de la sede', () => {
  it('sin fecha empieza hoy, el del hotel, y dura lo que se pide', async () => {
    const deNoche = calendarioEnMemoria([], [], '2026-12-23T03:00:00Z');
    expect(await ver(deNoche)).toMatchObject({
      hoy: '2026-12-22',
      desde: '2026-12-22',
      hasta: '2027-01-05',
    });
    expect(deNoche.pedidos).toEqual([{ desde: '2026-12-22', hasta: '2027-01-05' }]);
  });

  it.each([
    ['2026-11-21', 31, true],
    ['2026-11-20', 1, false],
    ['2028-12-21', 31, true],
    ['2028-12-22', 1, false],
    ['2026-12-22', 32, false],
    ['2026-12-22', 0, false],
    ['2026-02-30', 7, false],
    ['ayer', 7, false],
  ])('desde %s, %i noches: %s', async (desde, noches, sirve) => {
    const sede = vacia();
    const r = await ver(sede, desde, noches);
    if (sirve) expect(r).toMatchObject({ desde });
    else expect(r).toBe('calendario.rango_invalido');
    expect(sede.pedidos).toHaveLength(sirve ? 1 : 0);
  });

  it.each([
    ['2026-12-21', 15, true],
    ['2026-12-22', 14, true],
    ['2026-12-20', 7, false],
    ['2026-12-22', 15, false],
    ['2027-01-20', 7, false],
  ])('con PIN desde %s, %i noches: %s, y no lee nada si no alcanza', async (desde, noches, si) => {
    const sede = vacia();
    const r = await ver(sede, desde, noches, true);
    if (si) expect(r).toMatchObject({ desde });
    else expect(r).toBe('requiere-contrasena');
    expect(sede.pedidos).toHaveLength(si ? 1 : 0);
  });

  it('reparte las reservas por habitación y dice el tipo vendido solo si es otro', async () => {
    const sede = calendarioEnMemoria(
      [habitacion(101), habitacion(102, 'fuera-de-servicio')],
      [
        estadia(1001, 101, '2026-12-22', '2026-12-24'),
        estadia(1002, 101, '2026-12-24', '2026-12-26', { huespedId: null, tipoId: uuid(2) }),
      ],
      AHORA,
    );
    expect(await ver(sede)).toMatchObject({
      habitaciones: [
        {
          numero: '101',
          estadias: [
            { numero: 1001, huesped: 'Ana Pérez', tipoVendidoId: null },
            { numero: 1002, huesped: null, tipoVendidoId: uuid(2) },
          ],
        },
        { numero: '102', estado: 'fuera-de-servicio', estadias: [] },
      ],
    });
    expect(sede.nombrados).toEqual([[ANA]]);
  });

  it('no manda ids de huésped ni de habitación dentro de cada reserva', async () => {
    const sede = calendarioEnMemoria(
      [habitacion(101)],
      [estadia(1001, 101, '2026-12-22', '2026-12-24')],
      AHORA,
    );
    expect(JSON.stringify(await ver(sede))).not.toContain(ANA);
  });

  it('una fuera del inventario solo se ve si tiene reservas', async () => {
    const sede = calendarioEnMemoria(
      [habitacion(101, null), habitacion(102, null)],
      [estadia(1001, 102, '2026-12-22', '2026-12-24')],
      AHORA,
    );
    expect(await ver(sede)).toMatchObject({ habitaciones: [{ numero: '102', estado: null }] });
  });

  it('donde durmió antes de cambiar de habitación también se ve, aunque ya no se venda', async () => {
    const desde = { desde: '2026-12-20' as Fecha, hasta: '2026-12-22' as Fecha };
    const sede = calendarioEnMemoria(
      [habitacion(101, null), habitacion(102)],
      [
        estadia(1001, 102, '2026-12-20', '2026-12-24', {
          habitacionDesde: '2026-12-22' as Fecha,
        }),
      ],
      AHORA,
      [],
      [{ habitacionId: uuid(101), reservaId: uuid(6001), ...desde }],
    );
    const { habitaciones } = (await ver(sede)) as Calendario;
    expect(habitaciones).toMatchObject([
      { numero: '101', estadias: [], dejadas: [{ reservaId: uuid(6001), ...desde }] },
      { numero: '102', estadias: [{ habitacionDesde: '2026-12-22' }], dejadas: [] },
    ]);
  });

  it('lo apartado para un grupo se ve en su habitación, a nombre de la empresa que responde', async () => {
    const grupo = {
      ...{
        grupoId: uuid(8000),
        numero: 1,

        responsableId: ANA,
        companiaId: ANDINOS,
      },
    };
    const noches = { entrada: '2026-12-23' as Fecha, salida: '2026-12-26' as Fecha };
    const sede = calendarioEnMemoria([habitacion(101), habitacion(102)], [], AHORA, [
      {
        ...{ habitacionId: uuid(102), bloqueoId: uuid(8100), grupo, ...noches },
        hasta: '2026-12-22' as Fecha,
      },
    ]);
    const { habitaciones } = (await ver(sede)) as Calendario;
    expect(habitaciones).toMatchObject([
      { numero: '101', apartadas: [] },
      { numero: '102', apartadas: [{ bloqueoId: uuid(8100), ...noches, hasta: '2026-12-22' }] },
    ]);
    // Si viene por una empresa, responde la empresa: a la persona no se la nombra.
    const grupoVisto = { numero: 1, responsable: 'Transportes Andinos', deCompania: true };
    expect(habitaciones[1]?.apartadas[0]?.grupo).toMatchObject(grupoVisto);
    expect(sede.nombrados).toEqual([[ANA]]);
  });

  it('quien retiró el permiso deja de tener nombre el día después de salir', async () => {
    const sede = calendarioEnMemoria(
      [habitacion(101)],
      [
        estadia(1001, 101, '2026-12-18', '2026-12-21', { huespedId: RETIRADO }),
        estadia(1002, 101, '2026-12-21', '2026-12-22', { huespedId: RETIRADO }),
      ],
      AHORA,
    );
    expect(await ver(sede, '2026-12-18')).toMatchObject({
      habitaciones: [{ estadias: [{ huesped: null }, { huesped: 'Luis' }] }],
    });
  });
});
