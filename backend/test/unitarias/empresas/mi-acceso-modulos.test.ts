import { describe, expect, it } from 'vitest';
import { MODULO_DE_PERMISO } from '../../../src/compartido/dominio/permisos';
import type { RolEfectivo } from '../../../src/compartido/dominio/permisos';
import { ConsultarMiAcceso } from '../../../src/modulos/empresas/aplicacion/consultar-mi-acceso';
import { ConsultarDerechos } from '../../../src/modulos/suscripciones/aplicacion/consultar-derechos';
import { derechosEnMemoria, dia, otorgar, revocar } from '../suscripciones/derechos-en-memoria';
import { SEDE_1, SEDE_2 } from './equipo-en-memoria';

const QUIEN = {
  cuentaId: 'cccccccc-0000-4000-8000-000000000001',
  empresaId: 'eeeeeeee-0000-4000-8000-000000000001',
  sesionId: 'no-importa',
  metodo: 'pwd',
  sedeDispositivo: null,
} as const;
const SEDE_AJENA = '99999999-9999-4999-8999-999999999999';
const HOY = dia('2026-06-15');

/** Como quedará cuando existan esos módulos: hoy todos los permisos son del núcleo. */
const MAPA = {
  ...MODULO_DE_PERMISO,
  'huespedes.gestionar': 'servicios',
  'equipo.gestionar': 'lavanderia',
};

type EnSede = Parameters<typeof derechosEnMemoria>[1];

function armar(
  roles: readonly [string, RolEfectivo][],
  movimientos: EnSede = [],
  ahora: Date = HOY,
) {
  const memoria = derechosEnMemoria(() => ahora, movimientos);
  const miembro = {
    miembroId: 'm',
    esDueno: false,
    sedes: roles.map(([sedeId, rol]) => ({ sedeId, nombre: sedeId.slice(0, 4), rol })),
  };
  const consultar = new ConsultarMiAcceso(
    { leer: () => Promise.resolve(miembro) },
    new ConsultarDerechos(memoria.repositorio, { ahora: () => ahora }),
    MAPA,
  );
  return {
    memoria,
    modulos: async () => (await consultar.ejecutar(QUIEN)).sedes.map((s) => s.modulos),
  };
}
const en = (sedeId: string, m: ReturnType<typeof otorgar>) => ({ ...m, sedeId });

describe('módulos en mi acceso (#68)', () => {
  it('cada sede con lo suyo, en una sola lectura', async () => {
    const a = armar(
      [
        [SEDE_1, 'administrador'],
        [SEDE_2, 'administrador'],
      ],
      [
        en(SEDE_1, otorgar('servicios', '2026-01-01', null)),
        en(SEDE_2, otorgar('servicios', '2026-01-01', null)),
        en(SEDE_2, revocar('servicios', '2026-06-01')),
        en(SEDE_2, otorgar('lavanderia', '2026-01-01', null)),
      ],
    );
    const [centro, playa] = await a.modulos();
    expect(centro).toEqual([{ codigo: 'servicios', estado: 'activo' }]);
    expect(playa).toHaveLength(2);
    expect(playa).toContainEqual({ codigo: 'servicios', estado: 'solo-lectura' });
    expect(playa).toContainEqual({ codigo: 'lavanderia', estado: 'activo' });
    expect(a.memoria.lecturas()).toBe(1);
  });

  it('un empleado no se entera de los módulos que su rol no usa', async () => {
    const a = armar(
      [[SEDE_1, 'recepcion']],
      [
        en(SEDE_1, otorgar('servicios', '2026-01-01', null)),
        en(SEDE_1, otorgar('lavanderia', '2026-01-01', null)),
      ],
    );
    expect(await a.modulos()).toEqual([[{ codigo: 'servicios', estado: 'activo' }]]);
  });

  it('con roles distintos, el módulo de una sede no aparece en la otra', async () => {
    const movimientos = [SEDE_1, SEDE_2].map((s) =>
      en(s, otorgar('lavanderia', '2026-01-01', null)),
    );
    const a = armar(
      [
        [SEDE_1, 'administrador'],
        [SEDE_2, 'recepcion'],
      ],
      movimientos,
    );
    expect(await a.modulos()).toEqual([[{ codigo: 'lavanderia', estado: 'activo' }], []]);
  });

  it('vence justo a su hora, y lo de una sede ajena no se mezcla', async () => {
    const movimientos = [
      en(SEDE_1, otorgar('servicios', '2026-06-01', '2026-06-15')),
      en(SEDE_AJENA, otorgar('lavanderia', '2026-01-01', null)),
    ];
    const antes = new Date(HOY.getTime() - 1);
    expect(await armar([[SEDE_1, 'administrador']], movimientos, antes).modulos()).toEqual([
      [{ codigo: 'servicios', estado: 'activo' }],
    ]);
    expect(await armar([[SEDE_1, 'administrador']], movimientos).modulos()).toEqual([
      [{ codigo: 'servicios', estado: 'solo-lectura' }],
    ]);
  });

  it('sin sedes no lee nada', async () => {
    const a = armar([]);
    expect(await a.modulos()).toEqual([]);
    expect(a.memoria.lecturas()).toBe(0);
  });
});
