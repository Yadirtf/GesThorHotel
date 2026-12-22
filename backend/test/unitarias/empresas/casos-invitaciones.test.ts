import { describe, expect, it } from 'vitest';
import type { AccesoDePeticion } from '../../../src/compartido/dominio/acceso';
import { GestionarInvitaciones } from '../../../src/modulos/empresas/aplicacion/gestionar-invitaciones';
import type { MiembroEquipo } from '../../../src/modulos/empresas/dominio/equipo';
import { SEDE_1, SEDE_2 } from './equipo-en-memoria';
import { invitacionesEnMemoria } from './invitaciones-en-memoria';

const EMPRESA = 'eeeeeeee-0000-4000-8000-000000000001';
const DUENO = 'aaaaaaaa-0000-4000-8000-000000000001';
const ADMIN = 'aaaaaaaa-0000-4000-8000-000000000002';
const AHORA = new Date('2026-12-16T12:00:00Z');
const miembros: MiembroEquipo[] = [
  { miembroId: DUENO, esDueno: true, estado: 'activo', roles: [] },
  {
    miembroId: ADMIN,
    esDueno: false,
    estado: 'activo',
    roles: [{ sedeId: SEDE_1, rol: 'administrador' }],
  },
];
const como = (miembroId: string, esDueno: boolean) => ({
  cuentaId: 'cccccccc-0000-4000-8000-000000000001',
  empresaId: EMPRESA,
  acceso: {
    miembroId,
    esDueno,
    sedeActivaId: SEDE_1,
    rol: esDueno ? 'dueno' : 'administrador',
    permisos: ['equipo.ver', 'equipo.gestionar'],
    soloLectura: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Las Brisas', rol: esDueno ? 'dueno' : 'administrador' }],
  } satisfies AccesoDePeticion,
});
let n = 0;
const armar = (usados?: Set<string>) => {
  const memoria = invitacionesEnMemoria(miembros, usados);
  const tokens = { nuevo: () => ({ token: `token-${++n}`, hash: new Uint8Array([n]) }) };
  const casos = new GestionarInvitaciones(
    memoria.repositorio,
    tokens,
    () => `inv-${++n}`,
    () => AHORA,
  );
  return { ...memoria, casos };
};

describe('gestionar invitaciones', () => {
  it('invitar reserva el usuario, guarda solo el hash del token y deja un evento sin datos personales', async () => {
    const { casos, tokens, eventos, invitaciones } = armar(new Set(['ana.lasbrisas']));
    const r = await casos.invitar(como(DUENO, true), {
      nombre: '  Ana   María ',
      roles: [{ sedeId: SEDE_1, rol: 'recepcion' }],
    });
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor.usuario).toBe('ana.lasbrisas2');
    expect(r.valor.venceEn).toEqual(new Date('2026-12-19T12:00:00Z'));
    expect([...tokens.values()].join()).not.toContain(r.valor.token);
    expect(invitaciones.get(r.valor.invitacionId)?.nombre).toBe('Ana María');
    expect(eventos.map((e) => e.tipo)).toEqual(['empresas.invitacion-creada']);
    expect(JSON.stringify(eventos)).not.toMatch(/Ana|lasbrisas|token/);
  });

  it('reenviar da un token nuevo y cuenta el reenvío; anular libera el usuario', async () => {
    const { casos, tokens, usados, invitaciones } = armar();
    const r = await casos.invitar(como(DUENO, true), {
      nombre: 'Luis',
      roles: [{ sedeId: SEDE_2, rol: 'mantenimiento' }],
    });
    if (!r.ok) throw new Error(r.error.codigo);
    const antes = tokens.get(r.valor.invitacionId);
    const otro = await casos.reenviar(como(DUENO, true), r.valor.invitacionId);
    if (!otro.ok) throw new Error(otro.error.codigo);
    expect(otro.valor.token).not.toBe(r.valor.token);
    expect(tokens.get(r.valor.invitacionId)).not.toBe(antes);
    expect(invitaciones.get(r.valor.invitacionId)?.reenvios).toBe(1);
    expect((await casos.anular(como(DUENO, true), r.valor.invitacionId)).ok).toBe(true);
    expect(usados.has('luis.centro')).toBe(false);
    expect((await casos.anular(como(DUENO, true), r.valor.invitacionId)).ok).toBe(false);
  });

  it('el administrador invita en su sede, no ve las ajenas y para él no existen', async () => {
    const { casos } = armar();
    const delDueno = await casos.invitar(como(DUENO, true), {
      nombre: 'Eva',
      roles: [{ sedeId: SEDE_2, rol: 'recepcion' }],
    });
    const delAdmin = await casos.invitar(como(ADMIN, false), {
      nombre: 'Rosa',
      roles: [{ sedeId: SEDE_1, rol: 'ama-de-llaves' }],
    });
    if (!delDueno.ok || !delAdmin.ok) throw new Error('no invitó');
    const vistas = await casos.pendientes(como(ADMIN, false));
    expect(vistas.map((i) => i.nombre)).toEqual(['Rosa']);
    const r = await casos.anular(como(ADMIN, false), delDueno.valor.invitacionId);
    expect(r.ok ? 'ok' : r.error.codigo).toBe('invitaciones.inexistente');
  });

  it('quien ya no está activo no invita', async () => {
    const { casos } = armar();
    const r = await casos.invitar(como('aaaaaaaa-0000-4000-8000-000000000009', true), {
      nombre: 'Eva',
      roles: [{ sedeId: SEDE_1, rol: 'recepcion' }],
    });
    expect(r.ok ? 'ok' : r.error.codigo).toBe('equipo.fuera_de_alcance');
  });
});
