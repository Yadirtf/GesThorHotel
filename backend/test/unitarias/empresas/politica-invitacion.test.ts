import { describe, expect, it } from 'vitest';
import type { ActorEquipo } from '../../../src/modulos/empresas/dominio/equipo';
import {
  type Invitacion,
  MAXIMO_PENDIENTES,
} from '../../../src/modulos/empresas/dominio/invitacion';
import {
  puedeGestionar,
  validarAnulacion,
  validarNuevaInvitacion,
  validarReenvio,
} from '../../../src/modulos/empresas/dominio/politica-invitacion';

const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';
const SEDES = [S1, S2];
const dueno: ActorEquipo = { miembroId: 'dueno', esDueno: true, sedesQueAdministra: [] };
const admin: ActorEquipo = { miembroId: 'admin', esDueno: false, sedesQueAdministra: [S1] };
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const invitacion = (cambios: Partial<Invitacion> = {}): Invitacion => ({
  id: 'inv',
  nombre: 'Rosa',
  usuario: 'rosa.centro',
  roles: [{ sedeId: S1, rol: 'recepcion' }],
  estado: 'pendiente',
  venceEn: new Date('2026-12-20T00:00:00Z'),
  reenvios: 0,
  ...cambios,
});

describe('invitar', () => {
  it('el dueño invita con cualquier rol; siempre al menos una sede y sin pasar el tope', () => {
    expect(codigo(validarNuevaInvitacion(dueno, [{ sedeId: S2, rol: 'contador' }], SEDES, 0))).toBe(
      'ok',
    );
    expect(codigo(validarNuevaInvitacion(dueno, [], SEDES, 0))).toBe('invitaciones.sin_roles');
    expect(
      codigo(
        validarNuevaInvitacion(dueno, [{ sedeId: S1, rol: 'recepcion' }], SEDES, MAXIMO_PENDIENTES),
      ),
    ).toBe('invitaciones.tope');
    expect(
      codigo(validarNuevaInvitacion(dueno, [{ sedeId: 'otra', rol: 'recepcion' }], SEDES, 0)),
    ).toBe('equipo.sede_invalida');
  });

  it('un administrador solo invita con roles operativos en sus sedes', () => {
    expect(
      codigo(validarNuevaInvitacion(admin, [{ sedeId: S1, rol: 'ama-de-llaves' }], SEDES, 0)),
    ).toBe('ok');
    expect(
      codigo(validarNuevaInvitacion(admin, [{ sedeId: S1, rol: 'administrador' }], SEDES, 0)),
    ).toBe('equipo.rol_no_permitido');
    expect(codigo(validarNuevaInvitacion(admin, [{ sedeId: S1, rol: 'contador' }], SEDES, 0))).toBe(
      'equipo.rol_no_permitido',
    );
    expect(
      codigo(validarNuevaInvitacion(admin, [{ sedeId: S2, rol: 'recepcion' }], SEDES, 0)),
    ).toBe('equipo.fuera_de_alcance');
  });
});

describe('reenviar y anular', () => {
  it('el administrador no ve ni toca invitaciones fuera de su alcance: para él no existen', () => {
    const ajena = invitacion({ roles: [{ sedeId: S2, rol: 'recepcion' }] });
    const deContador = invitacion({ roles: [{ sedeId: S1, rol: 'contador' }] });
    expect(puedeGestionar(admin, invitacion())).toBe(true);
    expect(puedeGestionar(admin, ajena)).toBe(false);
    expect(codigo(validarReenvio(admin, ajena))).toBe('invitaciones.inexistente');
    expect(codigo(validarAnulacion(admin, deContador))).toBe('invitaciones.inexistente');
    expect(codigo(validarAnulacion(dueno, deContador))).toBe('ok');
  });

  it('solo pendientes, y con un tope de enlaces nuevos', () => {
    expect(codigo(validarReenvio(dueno, invitacion({ estado: 'aceptada' })))).toBe(
      'invitaciones.no_pendiente',
    );
    expect(codigo(validarAnulacion(dueno, invitacion({ estado: 'anulada' })))).toBe(
      'invitaciones.no_pendiente',
    );
    expect(codigo(validarReenvio(dueno, invitacion({ reenvios: 10 })))).toBe(
      'invitaciones.reenvios',
    );
    expect(codigo(validarReenvio(dueno, invitacion({ venceEn: new Date(0) })))).toBe('ok');
  });
});
