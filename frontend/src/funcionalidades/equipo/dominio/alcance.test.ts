import { describe, expect, it } from 'vitest';

import {
  asignacionesDe,
  mismosRoles,
  puedeGestionarA,
  rolesPorSede,
  usaVerificacion,
} from './alcance';
import type { Miembro } from './equipo';
import { validarInvitacion } from './validar-invitacion';

const miembro = (cambios: Partial<Miembro>): Miembro => ({
  miembroId: 'x',
  nombre: 'X',
  correo: null,
  esDueno: false,
  estado: 'activo',
  roles: [{ sedeId: 'a', rol: 'recepcion' }],
  ...cambios,
});
const admin = { miembroId: 'yo', esDueno: false, sedesQueAdministra: ['a'] };
const dueno = { miembroId: 'yo', esDueno: true, sedesQueAdministra: [] };

describe('a quién puede gestionar', () => {
  it('nadie se gestiona a sí mismo; el dueño a todos los demás', () => {
    expect(puedeGestionarA(dueno, miembro({ miembroId: 'yo' }))).toBe(false);
    expect(puedeGestionarA(dueno, miembro({ esDueno: true }))).toBe(true);
  });

  it('el administrador solo a quien está por completo en sus sedes con roles operativos', () => {
    expect(puedeGestionarA(admin, miembro({}))).toBe(true);
    expect(puedeGestionarA(admin, miembro({ esDueno: true }))).toBe(false);
    expect(puedeGestionarA(admin, miembro({ roles: [] }))).toBe(false);
    expect(puedeGestionarA(admin, miembro({ roles: [{ sedeId: 'b', rol: 'recepcion' }] }))).toBe(
      false,
    );
    expect(puedeGestionarA(admin, miembro({ roles: [{ sedeId: 'a', rol: 'contador' }] }))).toBe(
      false,
    );
  });
});

describe('a quién se le restablece la verificación (#176)', () => {
  it('solo a dueños y administradores activos: el resto aún no la usa', () => {
    expect(usaVerificacion(miembro({ esDueno: true }))).toBe(true);
    expect(usaVerificacion(miembro({ roles: [{ sedeId: 'a', rol: 'administrador' }] }))).toBe(true);
    expect(usaVerificacion(miembro({}))).toBe(false);
    expect(usaVerificacion(miembro({ esDueno: true, estado: 'inactivo' }))).toBe(false);
  });
});

describe('editor de roles', () => {
  it('pasa de la lista a un valor por sede y de vuelta, sin las sedes sin acceso', () => {
    const valores = rolesPorSede(['a', 'b'], [{ sedeId: 'b', rol: 'mantenimiento' }]);
    expect(valores).toEqual({ a: '', b: 'mantenimiento' });
    expect(asignacionesDe(valores)).toEqual([{ sedeId: 'b', rol: 'mantenimiento' }]);
  });

  it('compara roles sin importar el orden', () => {
    const uno = [
      { sedeId: 'a', rol: 'recepcion' as const },
      { sedeId: 'b', rol: 'contador' as const },
    ];
    expect(mismosRoles(uno, uno.toReversed())).toBe(true);
    expect(mismosRoles(uno, uno.slice(1))).toBe(false);
  });
});

describe('validar invitación', () => {
  const roles = [{ sedeId: 'a', rol: 'recepcion' as const }];
  it('limpia espacios y exige un nombre con letras, sin invisibles', () => {
    expect(validarInvitacion({ nombre: '  Rosa   Díaz ', roles })).toEqual({
      ok: true,
      valor: { nombre: 'Rosa Díaz', roles },
    });
    for (const malo of ['R', '12345', 'Ro\u200bsa', 'x'.repeat(121)]) {
      expect(validarInvitacion({ nombre: malo, roles }).ok).toBe(false);
    }
    expect(validarInvitacion({ nombre: 'Rosa', roles: [] })).toMatchObject({
      ok: false,
      error: { roles: expect.any(String) as string },
    });
  });
});
