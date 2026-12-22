import { describe, expect, it } from 'vitest';
import {
  PERMISOS,
  permisosDe,
  ROLES_SEDE,
  tienePermiso,
} from '../../../src/compartido/dominio/permisos';
import type { AccesosMiembro } from '../../../src/modulos/empresas/aplicacion/puertos/accesos';
import { ConsultarMiAcceso } from '../../../src/modulos/empresas/aplicacion/consultar-mi-acceso';
import { ResolverAcceso } from '../../../src/modulos/empresas/aplicacion/resolver-acceso';

const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';
const QUIEN = { cuentaId: 'c', empresaId: 'e' };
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
        'tarifas.gestionar',
        'reservas.gestionar',
        'politicas.gestionar',
        'huespedes.gestionar',
      ],
      ['reservas.gestionar', 'huespedes.gestionar'],
    ]);
    const nada = await new ConsultarMiAcceso(
      { leer: () => Promise.resolve(null) },
      SIN_LEER_MODULOS,
    ).ejecutar(QUIEN);
    expect(mio.miembroId).toBe('m');
    expect(nada).toEqual({ miembroId: null, esDueno: false, sedes: [] });
  });
});
