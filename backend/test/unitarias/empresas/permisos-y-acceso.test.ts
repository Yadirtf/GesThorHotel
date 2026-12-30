import { describe, expect, it } from 'vitest';
import {
  PERMISOS,
  permisosDe,
  ROLES_SEDE,
  rolesCon,
  tienePermiso,
} from '../../../src/compartido/dominio/permisos';
import type { AccesosMiembro } from '../../../src/modulos/empresas/aplicacion/puertos/accesos';
import { ConsultarMiAcceso } from '../../../src/modulos/empresas/aplicacion/consultar-mi-acceso';
import { ResolverAcceso } from '../../../src/modulos/empresas/aplicacion/resolver-acceso';

const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';
const QUIEN = {
  cuentaId: 'c',
  empresaId: 'e',
  sesionId: 'no-importa',
  metodo: 'pwd',
  sedeDispositivo: null,
} as const;
const resolver = (miembro: AccesosMiembro | null) =>
  new ResolverAcceso({ leer: () => Promise.resolve(miembro) });
const recepcionista: AccesosMiembro = {
  miembroId: 'm',
  esDueno: false,
  sedes: [
    { sedeId: S1, nombre: 'Centro', rol: 'administrador' },
    { sedeId: S2, nombre: 'Playa', rol: 'recepcion' },
  ],
};

/** Hoy ningún permiso es de un módulo opcional: mi acceso no debe gastar una lectura en ellos. */
const SIN_LEER_MODULOS = {
  ejecutar: () => Promise.reject(new Error('no debía leer los módulos')),
};

describe('una sesión de PIN solo entra a la sede de su dispositivo (#66)', () => {
  const conPin = (sedeDispositivo: string | null) =>
    ({ ...QUIEN, metodo: 'pin', sedeDispositivo }) as const;

  it('sin decir sede queda en esa; otra sede suya o un dispositivo sin sede, denegado', async () => {
    const r = await resolver(recepcionista).ejecutar(conPin(S2), null, 'reservas.gestionar');
    expect(r.ok && [r.valor.sedeActivaId, r.valor.sedes.map((s) => s.sedeId)]).toEqual([S2, [S2]]);
    for (const [quien, sede] of [
      [conPin(S2), S1],
      [conPin(null), S2],
      [conPin(null), null],
    ] as const) {
      const otra = await resolver(recepcionista).ejecutar(quien, sede, 'reservas.gestionar');
      expect(!otra.ok && otra.error.codigo).toBe('acceso.denegado');
    }
  });

  it('mi acceso tampoco le cuenta las demás', async () => {
    const consultar = new ConsultarMiAcceso(
      { leer: () => Promise.resolve(recepcionista) },
      SIN_LEER_MODULOS,
    );
    expect((await consultar.ejecutar(conPin(S2))).sedes.map((s) => s.sedeId)).toEqual([S2]);
    expect((await consultar.ejecutar(conPin(null))).sedes).toEqual([]);
  });
});

describe('matriz de permisos', () => {
  it('el dueño tiene todos; cada rol de sede, exactamente los suyos', () => {
    expect(permisosDe('dueno')).toEqual(PERMISOS);
    const conEquipo = ROLES_SEDE.filter((rol) => tienePermiso(rol, 'equipo.gestionar'));
    expect(conEquipo).toEqual(['administrador']);
    expect(ROLES_SEDE.filter((rol) => tienePermiso(rol, 'equipo.ver'))).toEqual(['administrador']);
    expect(ROLES_SEDE.filter((rol) => tienePermiso(rol, 'dispositivos.gestionar'))).toEqual([
      'administrador',
    ]);
    const conReservas = ROLES_SEDE.filter((rol) => tienePermiso(rol, 'reservas.gestionar'));
    expect(conReservas).toEqual(['administrador', 'recepcion']);
    const conPoliticas = ROLES_SEDE.filter((rol) => tienePermiso(rol, 'politicas.gestionar'));
    expect(conPoliticas).toEqual(['administrador']);
  });
});

describe('resolver el acceso de una petición', () => {
  it('el permiso vale según el rol en la sede pedida, no en otra', async () => {
    const enCentro = await resolver(recepcionista).ejecutar(QUIEN, S1, 'equipo.gestionar');
    expect(enCentro.ok && enCentro.valor).toMatchObject({ sedeActivaId: S1, rol: 'administrador' });
    const enPlaya = await resolver(recepcionista).ejecutar(QUIEN, S2, 'equipo.gestionar');
    expect(enPlaya.ok ? 'ok' : enPlaya.error.codigo).toBe('acceso.denegado');
  });

  it('con varias sedes y sin elegir, pide elegir; con una, la usa', async () => {
    const sinElegir = await resolver(recepcionista).ejecutar(QUIEN, null, 'equipo.ver');
    expect(sinElegir.ok ? 'ok' : sinElegir.error.codigo).toBe('sede.elegir');
    const una = await resolver({ ...recepcionista, sedes: [recepcionista.sedes[0]!] }).ejecutar(
      QUIEN,
      null,
      'equipo.ver',
    );
    expect(una.ok).toBe(true);
  });

  it('soporte entra en solo lectura, sin permisos de personas ni de huéspedes (ADR-0044)', async () => {
    const soporte = { ...QUIEN, metodo: 'soporte' } as const;
    const mirado = {
      ...recepcionista,
      sedes: recepcionista.sedes.map((s) => ({ ...s, rol: 'soporte' as const })),
    };
    const r = await resolver(mirado).ejecutar(soporte, S1, 'reservas.gestionar');
    expect(r.ok && r.valor).toMatchObject({ rol: 'soporte', soloLectura: true, esDueno: false });
    for (const permiso of [
      'equipo.ver',
      'huespedes.gestionar',
      'auditoria.ver',
      'cartera.ver',
    ] as const) {
      const negado = await resolver(mirado).ejecutar(soporte, S1, permiso);
      expect(negado.ok ? 'ok' : negado.error.codigo, permiso).toBe('acceso.denegado');
    }
  });

  it('sede ajena, inexistente o sin miembro: el mismo 403', async () => {
    for (const [miembro, sede] of [
      [recepcionista, '33333333-3333-4333-8333-333333333333'],
      [null, S1],
      [{ ...recepcionista, sedes: [] }, S1],
    ] as const) {
      const r = await resolver(miembro).ejecutar(QUIEN, sede, 'equipo.ver');
      expect(r.ok ? 'ok' : r.error.codigo).toBe('acceso.denegado');
    }
  });

  it('quien pone precios también lee los tipos de habitación a los que se los pone (#71)', () => {
    for (const rol of ROLES_SEDE) {
      const permisos = permisosDe(rol);
      if (permisos.includes('tarifas.gestionar')) {
        expect(permisos).toContain('habitaciones.gestionar');
      }
    }
  });

  it('mi acceso lista sedes con rol y permisos, o nada si no es miembro', async () => {
    const mio = await new ConsultarMiAcceso(
      { leer: () => Promise.resolve(recepcionista) },
      SIN_LEER_MODULOS,
    ).ejecutar(QUIEN);
    expect(mio.sedes.map((s) => s.permisos)).toEqual([
      [
        'equipo.ver',
        'equipo.gestionar',
        'dispositivos.gestionar',
        'habitaciones.gestionar',
        'estados.gestionar',
        'estados.limpiar',
        'estados.inspeccionar',
        'limpieza.asignar',
        'tarifas.gestionar',
        'reservas.gestionar',
        'reservas.deshacer_llegada',
        'folios.gestionar',
        'folios.anular_pagos',
        'caja.supervisar',
        'politicas.gestionar',
        'huespedes.gestionar',
        'companias.gestionar',
        'companias.ver',
        'cartera.ver',
        'cartera.cobrar',
        'informes.ver',
      ],
      [
        'estados.gestionar',
        'estados.limpiar',
        'reservas.gestionar',
        'folios.gestionar',
        'huespedes.gestionar',
        'companias.ver',
      ],
    ]);
    const nada = await new ConsultarMiAcceso(
      { leer: () => Promise.resolve(null) },
      SIN_LEER_MODULOS,
    ).ejecutar(QUIEN);
    expect(mio.miembroId).toBe('m');
    expect(nada).toEqual({ miembroId: null, esDueno: false, sedes: [] });
  });
});

it('a quién se le fía lo decide el dueño, y lo que deben lo ven quienes cobran (#101)', () => {
  expect(rolesCon('companias.fiar')).toEqual([]);
  expect(rolesCon('cartera.ver')).toEqual(['administrador', 'contador']);
  expect(rolesCon('cartera.cobrar')).toEqual(['administrador']);
});

it('las cifras del negocio no las ve recepción (#110)', () => {
  expect(rolesCon('informes.ver')).toEqual(['administrador', 'contador']);
});

it('solo el dueño y el administrador manejan las empresas a las que se factura (#92)', () => {
  expect(rolesCon('companias.gestionar')).toEqual(['administrador']);
  // Quien atiende la ficha de un huésped puede elegir por cuál empresa viene.
  expect(rolesCon('companias.ver')).toEqual(rolesCon('huespedes.gestionar'));
  // Al reservar se dice por cuál viene (#92): quien reserva tiene que poder verlas.
  expect(rolesCon('companias.ver')).toEqual(
    expect.arrayContaining([...rolesCon('reservas.gestionar')]),
  );
});

describe('quién reparte la limpieza y quién la hace (#89)', () => {
  it('reparten el administrador y el ama de llaves; les toca a ella y a las camareras', () => {
    expect(rolesCon('limpieza.asignar')).toEqual(['administrador', 'ama-de-llaves']);
    expect(rolesCon('limpieza.propias')).toEqual(['ama-de-llaves', 'camarera']);
    expect(permisosDe('camarera')).toEqual(['limpieza.propias']);
  });
});
