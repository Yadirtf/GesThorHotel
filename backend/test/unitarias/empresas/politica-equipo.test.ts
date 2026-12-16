import { describe, expect, it } from 'vitest';
import type { ActorEquipo, MiembroEquipo } from '../../../src/modulos/empresas/dominio/equipo';
import {
  actorVigente,
  rolesTrasCambio,
  validarCambioDueno,
  validarCambioEstado,
  vistaDelEquipo,
} from '../../../src/modulos/empresas/dominio/politica-equipo';

const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';
const SEDES = [S1, S2];
const dueno: ActorEquipo = { miembroId: 'dueno', esDueno: true, sedesQueAdministra: [] };
const admin: ActorEquipo = { miembroId: 'admin', esDueno: false, sedesQueAdministra: [S1] };
const miembro = (cambios: Partial<MiembroEquipo> = {}): MiembroEquipo => ({
  miembroId: 'rosa',
  esDueno: false,
  estado: 'activo',
  roles: [],
  ...cambios,
});
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);

describe('roles por sede', () => {
  it('el dueño reemplaza el conjunto entero, con roles distintos por sede', () => {
    const r = rolesTrasCambio(
      dueno,
      miembro({ roles: [{ sedeId: S2, rol: 'contador' }] }),
      [
        { sedeId: S1, rol: 'administrador' },
        { sedeId: S2, rol: 'recepcion' },
      ],
      SEDES,
    );
    expect(r).toEqual({
      ok: true,
      valor: [
        { sedeId: S1, rol: 'administrador' },
        { sedeId: S2, rol: 'recepcion' },
      ],
    });
  });

  it('nadie cambia sus propios roles ni los de un dueño', () => {
    expect(codigo(rolesTrasCambio(dueno, miembro({ miembroId: 'dueno' }), [], SEDES))).toBe(
      'equipo.a_si_mismo',
    );
    expect(codigo(rolesTrasCambio(dueno, miembro({ esDueno: true }), [], SEDES))).toBe(
      'equipo.es_dueno',
    );
  });

  it('rechaza sedes repetidas o ajenas al hotel', () => {
    const repetidas = [
      { sedeId: S1, rol: 'recepcion' as const },
      { sedeId: S1, rol: 'contador' as const },
    ];
    expect(codigo(rolesTrasCambio(dueno, miembro(), repetidas, SEDES))).toBe(
      'equipo.sedes_repetidas',
    );
    const ajena = [{ sedeId: '33333333-3333-4333-8333-333333333333', rol: 'recepcion' as const }];
    expect(codigo(rolesTrasCambio(dueno, miembro(), ajena, SEDES))).toBe('equipo.sede_invalida');
  });

  it('un administrador da solo roles operativos en sus sedes y conserva lo de las demás', () => {
    const objetivo = miembro({ roles: [{ sedeId: S2, rol: 'contador' }] });
    expect(rolesTrasCambio(admin, objetivo, [{ sedeId: S1, rol: 'recepcion' }], SEDES)).toEqual({
      ok: true,
      valor: [
        { sedeId: S2, rol: 'contador' },
        { sedeId: S1, rol: 'recepcion' },
      ],
    });
    expect(codigo(rolesTrasCambio(admin, objetivo, [{ sedeId: S1, rol: 'contador' }], SEDES))).toBe(
      'equipo.rol_no_permitido',
    );
    expect(
      codigo(rolesTrasCambio(admin, objetivo, [{ sedeId: S2, rol: 'recepcion' }], SEDES)),
    ).toBe('equipo.fuera_de_alcance');
  });

  it('un administrador no toca a otro administrador ni lo que dio un dueño en su sede', () => {
    const otroAdmin = miembro({ roles: [{ sedeId: S2, rol: 'administrador' }] });
    expect(codigo(rolesTrasCambio(admin, otroAdmin, [], SEDES))).toBe('equipo.fuera_de_alcance');
    const contador = miembro({ roles: [{ sedeId: S1, rol: 'contador' }] });
    expect(codigo(rolesTrasCambio(admin, contador, [], SEDES))).toBe('equipo.fuera_de_alcance');
  });
});

describe('baja y reactivación', () => {
  it('nunca a sí mismo ni al último dueño activo', () => {
    expect(codigo(validarCambioEstado(dueno, miembro({ miembroId: 'dueno' }), 'inactivo', 2))).toBe(
      'equipo.a_si_mismo',
    );
    expect(codigo(validarCambioEstado(dueno, miembro({ esDueno: true }), 'inactivo', 1))).toBe(
      'equipo.ultimo_dueno',
    );
    expect(codigo(validarCambioEstado(dueno, miembro({ esDueno: true }), 'inactivo', 2))).toBe(
      'ok',
    );
  });

  it('un administrador solo da de baja a quien está por completo en su alcance', () => {
    const propia = miembro({ roles: [{ sedeId: S1, rol: 'mantenimiento' }] });
    expect(codigo(validarCambioEstado(admin, propia, 'inactivo', 1))).toBe('ok');
    const repartida = miembro({
      roles: [
        { sedeId: S1, rol: 'recepcion' },
        { sedeId: S2, rol: 'recepcion' },
      ],
    });
    expect(codigo(validarCambioEstado(admin, repartida, 'inactivo', 1))).toBe(
      'equipo.fuera_de_alcance',
    );
    expect(codigo(validarCambioEstado(admin, miembro({ esDueno: true }), 'inactivo', 2))).toBe(
      'equipo.fuera_de_alcance',
    );
  });

  it('un administrador no alcanza a quien no tiene roles ni reactiva a nadie: eso es del dueño', () => {
    expect(codigo(validarCambioEstado(admin, miembro(), 'inactivo', 1))).toBe(
      'equipo.fuera_de_alcance',
    );
    expect(codigo(validarCambioEstado(admin, miembro({ estado: 'inactivo' }), 'activo', 1))).toBe(
      'equipo.fuera_de_alcance',
    );
    const despedida = miembro({ estado: 'inactivo', roles: [{ sedeId: S1, rol: 'recepcion' }] });
    expect(codigo(validarCambioEstado(admin, despedida, 'activo', 1))).toBe(
      'equipo.reactivar_solo_dueno',
    );
    expect(codigo(validarCambioEstado(dueno, despedida, 'activo', 1))).toBe('ok');
    expect(codigo(validarCambioEstado(dueno, miembro({ estado: 'inactivo' }), 'activo', 1))).toBe(
      'ok',
    );
  });
});

describe('actor vigente y vista del equipo', () => {
  it('el actor se arma con lo que tiene hoy; dado de baja no actúa', () => {
    expect(actorVigente(null)).toBeNull();
    expect(actorVigente(miembro({ estado: 'inactivo', esDueno: true }))).toBeNull();
    const roles = [
      { sedeId: S1, rol: 'administrador' as const },
      { sedeId: S2, rol: 'recepcion' as const },
    ];
    expect(actorVigente(miembro({ roles }))).toEqual({
      miembroId: 'rosa',
      esDueno: false,
      sedesQueAdministra: [S1],
    });
  });

  it('un administrador ve a su gente y a los dueños activos sin su correo', () => {
    const ver = (m: MiembroEquipo) => ({ ...m, correo: `${m.miembroId}@x.test` });
    const todos = [
      ver(miembro({ miembroId: 'jefa', esDueno: true })),
      ver(miembro({ miembroId: 'exjefe', esDueno: true, estado: 'inactivo' })),
      ver(miembro({ miembroId: 'rosa', roles: [{ sedeId: S1, rol: 'recepcion' }] })),
      ver(miembro({ miembroId: 'luis', roles: [{ sedeId: S2, rol: 'recepcion' }] })),
      ver(miembro({ miembroId: 'sinrol' })),
    ];
    expect(vistaDelEquipo(dueno, todos)).toHaveLength(5);
    expect(vistaDelEquipo(admin, todos).map((m) => [m.miembroId, m.correo])).toEqual([
      ['jefa', null],
      ['rosa', 'rosa@x.test'],
    ]);
  });
});

describe('dueños', () => {
  it('solo un dueño nombra o quita dueños, nunca a sí mismo, y siempre queda uno', () => {
    expect(codigo(validarCambioDueno(admin, miembro(), true, 1))).toBe('equipo.rol_no_permitido');
    expect(codigo(validarCambioDueno(dueno, miembro({ miembroId: 'dueno' }), false, 2))).toBe(
      'equipo.a_si_mismo',
    );
    expect(codigo(validarCambioDueno(dueno, miembro({ esDueno: true }), false, 1))).toBe(
      'equipo.ultimo_dueno',
    );
    expect(codigo(validarCambioDueno(dueno, miembro(), true, 1))).toBe('ok');
  });
});
