import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { armarPurgaInvitaciones, type Hotel } from './apoyo-purga-invitaciones';
import { armarSesionesPg } from './apoyo-sesiones';

/** Las funciones públicas de invitación devuelven el contexto que traía la transacción (#170). */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const p = armarPurgaInvitaciones(s);

let hotel: Hotel;
beforeAll(async () => {
  hotel = await s.registrarCuenta();
});

/** Corre `consulta` con un contexto ajeno fijado y devuelve el contexto que queda después. */
async function contextoTras(consulta: string, parametros: unknown[]) {
  const ajeno = { empresa: randomUUID(), usuario: randomUUID(), sede: randomUUID() };
  const cliente = await s.admin.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.empresa_id', $1, true), set_config('app.usuario_id', $2, true),
              set_config('app.sede_id', $3, true)`,
      [ajeno.empresa, ajeno.usuario, ajeno.sede],
    );
    const resultado = await cliente.query(consulta, parametros);
    const { rows } = await cliente.query<{ empresa: string; usuario: string; sede: string }>(
      `SELECT current_setting('app.empresa_id') AS empresa, current_setting('app.usuario_id') AS usuario,
              current_setting('app.sede_id') AS sede`,
    );
    return { ajeno, despues: rows[0], filas: resultado.rows };
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
  }
}

const hashDe = (token: string) => createHash('sha256').update(token, 'utf8').digest();

describe('contexto de las funciones de invitación', () => {
  it('ver_invitacion no deja la empresa del token ni borra la que había', async () => {
    const enlace = await p.invitar(hotel, 'Sara Contexto');
    const r = await contextoTras('SELECT * FROM plataforma.ver_invitacion($1)', [
      hashDe(enlace.token),
    ]);
    expect(r.filas).toHaveLength(1);
    expect(r.despues?.empresa).toBe(r.ajeno.empresa);
  });

  it('aceptar_invitacion devuelve empresa, usuario y sede como estaban', async () => {
    const enlace = await p.invitar(hotel, 'Lina Contexto');
    const hash = await s.hasheador.hashear('una frase muy segura');
    const r = await contextoTras(
      `SELECT * FROM plataforma.aceptar_invitacion($1, $2, 'Lina Contexto', $3, NULL)`,
      [hashDe(enlace.token), randomUUID(), hash],
    );
    expect(r.filas).toHaveLength(1);
    expect(r.despues).toEqual({
      empresa: r.ajeno.empresa,
      usuario: r.ajeno.usuario,
      sede: r.ajeno.sede,
    });
  });

  it('purgar_invitaciones devuelve empresa, usuario y sede como estaban, aunque haya retirado', async () => {
    const enlace = await p.invitar(hotel, 'Nora Contexto');
    await p.vencer(enlace.invitacionId, '45 days');
    const r = await contextoTras(
      `SELECT plataforma.purgar_invitaciones(now() - interval '30 days', 1000) AS retiradas`,
      [],
    );
    expect(Number((r.filas[0] as { retiradas: number }).retiradas)).toBeGreaterThanOrEqual(1);
    expect(r.despues).toEqual({
      empresa: r.ajeno.empresa,
      usuario: r.ajeno.usuario,
      sede: r.ajeno.sede,
    });
  });
});
