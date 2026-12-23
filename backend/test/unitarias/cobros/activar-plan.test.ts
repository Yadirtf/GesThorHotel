import { fallo } from '@gesthor/dominio';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivarPlan } from '../../../src/modulos/cobros/aplicacion/activar-plan';
import type { Derechos } from '../../../src/modulos/cobros/aplicacion/puertos/derechos';
import type { Orden } from '../../../src/modulos/cobros/dominio/orden';
import { contexto, IDS } from '../../integracion/rls/conexion-como-app';
import { armar, enA, ordenId } from './apoyo-ordenes';

let t: ReturnType<typeof armar>;
let llamadas: unknown[][];
const derechos: Derechos = {
  otorgar: vi.fn<Derechos['otorgar']>((c, p) => anotar('otorgar', c.sedeActivaId, p)),
  retirar: vi.fn<Derechos['retirar']>((c, ref) => anotar('retirar', c.sedeActivaId, ref)),
};
const anotar = (...que: unknown[]) => {
  llamadas.push(que);
  return Promise.resolve({ ok: true, valor: null } as const);
};
const activar = () =>
  new ActivarPlan(t.repositorio, derechos, ({ empresaId }, sedeId) => contexto(empresaId, sedeId));

beforeEach(async () => {
  t = armar('real');
  llamadas = [];
  await t.conPago();
  t.responde();
  await t.confirmar.ejecutar(enA, ordenId, 'tx-1');
  poner({
    modulosDelPlan: ['servicios'],
    sedes: [
      { sedeId: IDS.sedeA1, habitaciones: 20, modulos: ['lavanderia'] },
      { sedeId: IDS.sedeA2, habitaciones: 5, modulos: [] },
    ],
  });
});
const poner = (cambios: Partial<Orden>) =>
  t.ordenes.set(`${IDS.empresaA}/${ordenId}`, { ...t.orden()!, ...cambios });

describe('activar el plan de una orden', () => {
  it('enciende en cada sede lo del plan y lo que se le sumó, por los días pagados', async () => {
    await activar().ejecutar(enA, ordenId);
    const comun = {
      pagoRef: ordenId,
      desde: new Date('2026-12-23T05:00:00Z'),
      venceEn: new Date('2027-01-23T05:00:00Z'),
      catalogoVersion: t.orden()?.catalogoVersion,
    };
    expect(llamadas).toEqual([
      ['otorgar', IDS.sedeA1, { ...comun, modulos: ['servicios', 'lavanderia'] }],
      ['otorgar', IDS.sedeA2, { ...comun, modulos: ['servicios'] }],
    ]);
  });

  it('devuelta, retira; si se devuelve mientras se enciende, también', async () => {
    poner({ estado: 'anulada' });
    await activar().ejecutar(enA, ordenId);
    expect(llamadas.map(([que]) => que)).toEqual(['retirar', 'retirar']);

    poner({ estado: 'pagada' });
    llamadas = [];
    vi.mocked(derechos.otorgar).mockImplementationOnce((c, p) => {
      poner({ estado: 'anulada' });
      return anotar('otorgar', c.sedeActivaId, p);
    });
    await activar().ejecutar(enA, ordenId);
    expect(llamadas.map(([que]) => que)).toEqual(['otorgar', 'otorgar', 'retirar', 'retirar']);
  });

  it('sin vigencia (de prueba o cobrada de más) o sin módulos no toca nada', async () => {
    poner({ vigencia: null });
    await activar().ejecutar(enA, ordenId);
    poner({
      vigencia: { desde: '2026-12-23', hasta: '2027-01-23' } as unknown as Orden['vigencia'],
      modulosDelPlan: [],
      sedes: [{ sedeId: IDS.sedeA1, habitaciones: 1, modulos: [] }],
    });
    await activar().ejecutar(enA, ordenId);
    expect(llamadas).toEqual([]);
  });

  it('un rechazo o una orden que no está fallan, para que la cola lo reintente', async () => {
    vi.mocked(derechos.otorgar).mockResolvedValueOnce(fallo({ mensaje: 'sin catálogo' }));
    await expect(activar().ejecutar(enA, ordenId)).rejects.toThrow(
      `sede ${IDS.sedeA1}: sin catálogo`,
    );
    // La otra sede sí se enciende.
    expect(llamadas.map(([, sede]) => sede)).toEqual([IDS.sedeA2]);
    poner({ sedes: [{ sedeId: null, habitaciones: 1, modulos: ['servicios'] }] });
    await expect(activar().ejecutar(enA, ordenId)).rejects.toThrow('de qué sede');
    await expect(activar().ejecutar(enA, IDS.sedeB1)).rejects.toThrow('No existe la orden');
  });
});
