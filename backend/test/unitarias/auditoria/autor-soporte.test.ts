import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ConsultarActividad } from '../../../src/modulos/auditoria/aplicacion/consultar-actividad';
import type { Hecho } from '../../../src/modulos/auditoria/dominio/movimiento';

const SEDE = '11111111-1111-4111-8111-111111111111';
const SOLICITANTE: Solicitante = {
  cuentaId: '22222222-2222-4222-8222-222222222222',
  empresaId: '33333333-3333-4333-8333-333333333333',
  acceso: {
    ...{ miembroId: 'm1', esDueno: true, sedeActivaId: SEDE, rol: 'dueno', permisos: [] },
    ...{ sedes: [{ sedeId: SEDE, nombre: 'Centro', rol: 'dueno' }], soloLectura: false },
  },
};
const hecho = (tipo: string): Hecho => ({
  id: tipo,
  ocurridoEn: new Date('2026-12-30T15:00:00Z'),
  tipo,
  carga: {},
  usuarioId: 'cuenta-1',
  sedeId: null,
  dispositivo: null,
});

describe('quién aparece como autor (#118)', () => {
  it('en lo del soporte, nadie: aunque quien entró también sea del equipo', async () => {
    const hechos = ['identidad.sesion-abierta', 'identidad.soporte-iniciado'].map(hecho);
    const consultar = new ConsultarActividad(
      { leer: () => Promise.resolve(hechos) },
      {
        leer: () =>
          Promise.resolve({
            personas: [{ miembroId: 'm1', cuentaId: 'cuenta-1', nombre: 'Ana' }],
            sedes: new Map(),
            invitaciones: new Map(),
          }),
      },
      { leer: () => Promise.resolve(new Map()) },
      { leer: () => Promise.resolve(new Map()) },
      () => null,
    );
    const r = await consultar.ejecutar(SOLICITANTE, {
      desde: '2026-12-30',
      hasta: '2026-12-30',
      miembroId: null,
      grupo: null,
      despuesDe: null,
    });
    expect(r.ok && r.valor.movimientos.map(({ autor }) => autor?.nombre ?? null)).toEqual([
      'Ana',
      null,
    ]);
  });
});
