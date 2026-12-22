import { describe, expect, it } from 'vitest';
import type { ContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EjecutorIdentidad } from '../../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { InvitacionesPg } from '../../../src/modulos/empresas/infraestructura/invitaciones-pg';
import { tokensInvitacion } from '../../../src/modulos/empresas/infraestructura/tokens-invitacion';
import { DirectorioCuentasPg } from '../../../src/modulos/identidad/infraestructura/directorio-cuentas-pg';
import { huella } from '../../../src/modulos/identidad/infraestructura/huella';
import { InvitacionesPublicasPg } from '../../../src/modulos/identidad/infraestructura/invitaciones-publicas-pg';

/**
 * Traducción de filas de los adaptadores de invitaciones, con una transacción falsa que responde en orden. Las
 * consultas mismas se prueban contra PostgreSQL en test/integracion/invitaciones.test.ts.
 */
function transaccionFalsa(respuestas: unknown[][]) {
  const llamadas: number[] = [];
  const tx = {
    execute: () => {
      llamadas.push(llamadas.length);
      return Promise.resolve({ rows: respuestas.shift() ?? [] });
    },
  } as unknown as Transaccion;
  const ejecutor = { ejecutar: (_c: unknown, t: (tx: Transaccion) => unknown) => t(tx) };
  return { llamadas, ejecutor };
}
const contexto = { empresaId: 'e' } as unknown as ContextoEmpresa;
const fila = {
  id: 'inv',
  nombre: 'Rosa',
  usuario: 'rosa.centro',
  roles: [
    { sedeId: 's1', rol: 'recepcion' },
    { sedeId: 's2', rol: 'inventado' },
  ],
  estado: 'pendiente',
  vence_en: '2026-12-19T12:00:00Z',
  reenvios: 1,
};

describe('adaptadores de invitaciones', () => {
  it('las filas se vuelven invitaciones y descartan roles que no existen', async () => {
    const { ejecutor } = transaccionFalsa([[fila]]);
    const [i] = await new InvitacionesPg(ejecutor as EjecutorEmpresa).pendientes(contexto);
    expect(i).toEqual({
      id: 'inv',
      nombre: 'Rosa',
      usuario: 'rosa.centro',
      roles: [{ sedeId: 's1', rol: 'recepcion' }],
      estado: 'pendiente',
      venceEn: new Date('2026-12-19T12:00:00Z'),
      reenvios: 1,
    });
  });

  it('la gestión bloquea la empresa y recorre cada operación', async () => {
    const miembro = { id: 'm', cuenta_id: 'c', es_dueno: true, estado: 'activo', roles: [] };
    const { ejecutor, llamadas } = transaccionFalsa([
      [],
      [miembro],
      [{ id: 's1', nombre: 'Centro' }],
      [{ cantidad: 3 }],
      [fila],
      [{ usuario: 'rosa.centro2' }],
    ]);
    const r = await new InvitacionesPg(ejecutor as EjecutorEmpresa).gestionar(
      contexto,
      async (c) => {
        const venceEn = new Date();
        return {
          miembro: await c.miembro('m'),
          sedes: await c.sedes(),
          sinAceptar: await c.sinAceptar(),
          invitacion: await c.invitacion('inv'),
          usuario: await c.reservarUsuario('rosa.centro', 'inv'),
          nada: await Promise.all([
            c.crear({ id: 'i', nombre: 'n', usuario: 'u', roles: [], creadaPor: 'm', venceEn }),
            c.renovar('i', venceEn),
            c.anular('i'),
            c.emitirToken('i', new Uint8Array(32), venceEn),
            c.registrar({ tipo: 'empresas.invitacion-creada', ocurridoEn: venceEn, carga: {} }),
          ]),
        };
      },
    );
    expect(r.miembro?.esDueno).toBe(true);
    expect(r.sedes.get('s1')).toBe('Centro');
    expect(r.sinAceptar).toBe(3);
    expect(r.invitacion?.usuario).toBe('rosa.centro');
    expect(r.usuario).toBe('rosa.centro2');
    expect(llamadas.length).toBeGreaterThanOrEqual(11);
  });

  it('el token del enlace tiene 256 bits y a la base va su SHA-256', () => {
    const { token, hash } = tokensInvitacion.nuevo();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(hash).equals(huella(token))).toBe(true);
  });

  it('identidad traduce la vista, cada resultado de aceptar y el directorio', async () => {
    const vista = {
      empresa: 'H',
      nombre: 'R',
      usuario: 'r.c',
      vence_en: '2026-12-19T12:00:00Z',
      roles: [],
    };
    const publica = (filas: unknown[][]) =>
      new InvitacionesPublicasPg(transaccionFalsa(filas).ejecutor as unknown as EjecutorIdentidad);
    expect((await publica([[vista]]).ver('t'))?.venceEn).toEqual(new Date('2026-12-19T12:00:00Z'));
    expect(await publica([[]]).ver('t')).toBeNull();
    const nueva = { tipo: 'nueva' as const, cuentaId: 'c', nombre: 'R', hash: 'h' };
    for (const [filas, esperado] of [
      [[{ resultado: 'aceptada', usuario: 'r.c' }], { resultado: 'aceptada', usuario: 'r.c' }],
      [[{ resultado: 'sin_verificar', usuario: null }], { resultado: 'sin_verificar' }],
      [[], { resultado: 'invalida' }],
    ] as const) {
      expect(await publica([[...filas]]).aceptar('t', nueva)).toEqual(esperado);
    }
    expect(await publica([[]]).aceptar('t', { tipo: 'existente', cuentaId: 'c' })).toEqual({
      resultado: 'invalida',
    });
    const { ejecutor } = transaccionFalsa([
      [{ cuenta_id: 'c', nombre: 'Ana', correo: 'ana.centro' }],
    ]);
    const directorio = await new DirectorioCuentasPg(ejecutor as EjecutorEmpresa).delEquipo(
      contexto,
    );
    expect(directorio.get('c')).toEqual({ nombre: 'Ana', correo: 'ana.centro' });
  });
});
