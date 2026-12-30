import { Dinero, type Fecha } from '@gesthor/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import {
  LECTURAS_OCUPACION,
  type LecturasOcupacion,
} from '../../src/modulos/informes/aplicacion/puertos/lecturas-ocupacion';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** El informe de ocupación por HTTP (#110), con las lecturas en memoria. */
const RUTA = '/api/v1/informes/ocupacion';
const DIA = '2026-01-02' as Fecha;
const lecturas: LecturasOcupacion = {
  leer: () =>
    Promise.resolve({
      vendidas: new Map([
        [DIA, { vendidas: 3, sinLlegada: 1, ingreso: Dinero.dePesos(400_000n), extra: 'x' }],
      ]),
      primeraVendida: DIA,
      cerrados: new Map([[DIA, 4]]),
      primerCierre: DIA,
      activasHoy: 9,
      cobrosPorCancelar: Dinero.dePesos(20_000n),
    }),
};
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
const conRol = (rol: RolSede) =>
  a.darAccesos({
    ...{ miembroId: MIEMBRO, esDueno: false },
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const ver = (consulta: string) => a.con(a.api.get(`${RUTA}?${consulta}`), SEDE_1);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [{ provide: LECTURAS_OCUPACION, useValue: lecturas }]);
});
afterAll(() => a.app.close());

describe('el informe de ocupación por HTTP', () => {
  it('por día y del periodo, con lo justo y sin guardarse en el navegador', async () => {
    conRol('contador');
    const r = await ver('desde=2026-01-01&hasta=2026-01-02').expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const lleno = {
      ...{ habitaciones: 4, vendidas: 3, sinLlegada: 1, ingreso: '400000.00' },
      ...{ ocupacion: '75.0', adr: '133333.00', revpar: '100000.00' },
    };
    const vacio = {
      ...{ habitaciones: 0, vendidas: 0, sinLlegada: 0, ingreso: '0.00' },
      ...{ ocupacion: null, adr: null, revpar: null },
    };
    expect(r.body).toEqual({
      ...{ desde: '2026-01-01', hasta: DIA, primerCierre: DIA, sinCerrar: 0 },
      ...{ cumplido: lleno, porVenir: vacio, cobrosPorCancelar: '20000.00' },
      dias: [
        { fecha: '2026-01-01', estado: 'sin-datos', ...vacio },
        { fecha: DIA, estado: 'cerrado', ...lleno },
      ],
    });
  });

  it('recepción y los demás no: 403', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'camarera', 'mantenimiento'] as const) {
      conRol(rol);
      await ver('desde=2026-01-01&hasta=2026-01-02').expect(403);
    }
  });

  it('fechas que faltan, sobran, no existen o piden más de un año: 400', async () => {
    conRol('administrador');
    for (const consulta of [
      '',
      'desde=2026-01-01',
      'desde=2026-01-01&hasta=2026-01-02&sede=otra',
      'desde=2026-01-01&desde=2026-01-02&hasta=2026-01-03',
      'desde[]=2026-01-01&hasta=2026-01-02',
    ])
      await ver(consulta).expect(400);
    const codigo = async (consulta: string) =>
      ((await ver(consulta).expect(400)).body as { codigo: string }).codigo;
    expect(await codigo('desde=2026-02-30&hasta=2026-03-01')).toBe('informes.fechas_invalidas');
    expect(await codigo('desde=2026-01-02&hasta=2026-01-01')).toBe('informes.fechas_invalidas');
    expect(await codigo('desde=2026-01-01&hasta=2027-01-02')).toBe('informes.periodo_largo');
  });
});
