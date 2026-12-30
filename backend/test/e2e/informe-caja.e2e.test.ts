import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { ConsultarInformeCaja } from '../../src/modulos/folios/aplicacion/consultar-informe-caja';
import { MEDIOS } from '../../src/modulos/folios/dominio/movimiento';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import {
  CAJA,
  consultar,
  OTRA,
  pedido,
  PERSONA,
  REGISTRADA,
  suceso,
  ABIERTA_EN,
  EMPRESA,
} from '../unitarias/folios/informe-caja-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** El informe de caja por HTTP (#110), con las cajas en memoria: contrato, permisos y entradas. */
const RUTA = '/api/v1/informes/caja';
const MES = 'desde=2026-12-01&hasta=2026-12-31';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
const conRol = (rol: RolSede) =>
  a.darAccesos({
    ...{ miembroId: MIEMBRO, esDueno: false },
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const ver = (ruta: string) => a.con(a.api.get(`${RUTA}${ruta}`), SEDE_1);
const codigo = async (ruta: string, estado = 400) =>
  ((await ver(ruta).expect(estado)).body as { codigo: string }).codigo;

beforeAll(async () => {
  a = await armarAutorizacion([], () => [{ provide: ConsultarInformeCaja, useValue: consultar }]);
});
afterAll(() => a.app.close());

const CEROS = {
  ...{ cobradoHuespedes: '0.00', cobradoEmpresas: '0.00', devuelto: '0.00', anulado: '0.00' },
  ...{ neto: '0.00', faltante: '0.00', sobrante: '0.00' },
};
const EFECTIVO = {
  ...{ ...CEROS, medio: 'efectivo', cobradoHuespedes: '80000.00', devuelto: '20000.00' },
  ...{ anulado: '-10000.00', neto: '50000.00' },
};
const vacios = MEDIOS.map((medio) => ({ ...CEROS, medio }));
const suyos = [EFECTIVO, ...vacios.slice(1)];

describe('el informe de caja por HTTP', () => {
  it('por persona y medio, con las retenciones y sin guardarse en el navegador', async () => {
    conRol('contador');
    const r = await ver(`?${MES}`).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const { retenciones, ...resto } = r.body as { retenciones: unknown[] };
    expect(resto).toEqual({
      ...{ abiertas: { cuantas: 1, desde: ABIERTA_EN }, medios: suyos, hayMasRetenciones: true },
      anuladoDeAntes: [
        { persona: PERSONA, cuantas: 2 },
        { persona: null, cuantas: 1 },
      ],
      personas: [
        { persona: PERSONA, turnos: 2, medios: suyos },
        // Ya no se puede nombrar: va al final.
        { persona: null, turnos: 1, medios: vacios },
      ],
    });
    expect(retenciones).toHaveLength(200);
    expect(retenciones[0]).toEqual({
      empresa: { companiaId: EMPRESA, nit: '900123456', razonSocial: 'Andinos S.A.S.' },
      ...{ retencion: 'reteica', persona: null, cuantas: 1 },
      ...{ vigente: '5000.00', anulado: '0.00' },
    });
    expect(pedido.tramos.at(-1)).toEqual({
      inicio: new Date('2026-12-01T10:00:00.000Z'),
      fin: new Date('2027-01-01T10:00:00.000Z'),
    });
  });

  it('las cajas de 30 en 30, con lo que conviene mirar', async () => {
    conRol('administrador');
    const r = await ver(`/turnos?${MES}`).expect(200);
    const { turnos, siguiente } = r.body as { turnos: object[]; siguiente: string };
    expect(turnos).toHaveLength(30);
    expect(turnos[0]).toMatchObject({
      ...{ devolucionesDeQuienCobro: 1, anulaciones: 2 },
      turno: { id: CAJA, persona: PERSONA, propia: false, base: '10000.00' },
    });
    await ver(`/turnos?${MES}&cursor=${siguiente}`).expect(200);
    await ver(`/turnos?${MES}&cursor=inventado`).expect(400);
  });

  it('una caja: sus devoluciones y anulaciones, con lo justo', async () => {
    conRol('contador');
    const r = await ver(`/turnos/${CAJA}`).expect(200);
    const { turno, ...resto } = r.body as { turno: object };
    expect(turno).toMatchObject({ id: CAJA, base: '10000.00' });
    const comun = { medio: 'efectivo', monto: '10000.00', registradaEn: REGISTRADA };
    expect(resto).toEqual({
      ...{ medios: suyos, hayMasDevoluciones: false, hayMasAnulaciones: false },
      devoluciones: [
        { ...comun, id: suceso(0).id, reserva: 1043, deQuienCobro: true, anulada: false },
      ],
      anulaciones: [
        {
          ...{ ...comun, id: suceso(500).id, clase: 'pago', reserva: 1043, empresa: null },
          ...{ motivo: 'repetido', persona: null },
        },
        {
          ...{ ...comun, id: suceso(501).id, clase: 'pago-empresa', reserva: null },
          ...{ empresa: 'Andinos S.A.S.', motivo: 'empresa-equivocada', persona: PERSONA },
        },
      ],
    });
    pedido.devoluciones = 101;
    const lleno = (await ver(`/turnos/${CAJA}`).expect(200)).body as typeof resto & {
      devoluciones: unknown[];
      hayMasDevoluciones: boolean;
      hayMasAnulaciones: boolean;
    };
    expect(lleno).toMatchObject({ hayMasDevoluciones: true, hayMasAnulaciones: false });
    expect(lleno.devoluciones).toHaveLength(100);
  });

  it('la abierta, la ajena y la que no existe responden igual', async () => {
    conRol('contador');
    for (const id of [OTRA, randomUUID(), 'x'])
      expect(await codigo(`/turnos/${id}`, 404)).toBe('caja.no_encontrada');
  });

  it('recepción y los demás no: 403', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'camarera', 'mantenimiento'] as const) {
      conRol(rol);
      for (const ruta of [`?${MES}`, `/turnos?${MES}`, `/turnos/${CAJA}`])
        await ver(ruta).expect(403);
    }
  });

  it('fechas que faltan, sobran o piden más de 31 días: 400', async () => {
    conRol('contador');
    for (const donde of ['', '/turnos']) {
      for (const consulta of ['', '?desde=2026-12-01', `?${MES}&sede=otra`, `?${MES}&desde=x`])
        await ver(`${donde}${consulta}`).expect(400);
      expect(await codigo(`${donde}?desde=2026-12-01&hasta=2027-01-01`)).toBe(
        'informes.periodo_largo',
      );
      expect(await codigo(`${donde}?desde=2026-12-02&hasta=2026-12-01`)).toBe(
        'informes.fechas_invalidas',
      );
    }
  });
});
