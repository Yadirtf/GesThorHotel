import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GestionarDispositivos } from '../../src/modulos/identidad/aplicacion/gestionar-dispositivos';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';
import { armarSesionesPg, codigo, CONTRASENA } from './apoyo-sesiones';
import { sembrarMiembro } from './rls/semillas';

/** Quién gestiona los dispositivos compartidos (#203): la base lo relee, no se fía de la API. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const f = apoyoSegundoFactor(s);
const dispositivos = new GestionarDispositivos(s.repos.dispositivos, s.secretos);

type Hotel = Awaited<ReturnType<typeof f.duenaInscrita>>;
let hotel: Hotel;
beforeAll(async () => {
  hotel = await f.duenaInscrita();
});

const ctxDe = async (h: Hotel) => ({
  cuentaId: h.cuentaId,
  empresaId: h.empresaId,
  sedeId: h.sedeId,
  sesionId: (await s.firmador?.verificar(h.activado.acceso.token))?.sesionId ?? '',
});
const sql = async (consulta: string, valores: unknown[]) =>
  (await s.admin.pool.query<{ id: string }>(consulta, valores)).rows;

/** Alguien del hotel con ese rol, solo en la primera sede. */
async function miembroCon(h: Hotel, rol: string): Promise<string> {
  const cuentaId = await sembrarMiembro(h.empresaId, {
    correo: `${rol}-${randomUUID()}@gesthor.test`,
    hash: await s.hasheador.hashear(CONTRASENA),
  });
  await sql(
    `INSERT INTO public.roles_sede (empresa_id, miembro_id, sede_id, rol)
     SELECT empresa_id, id, $3, $4 FROM public.miembros WHERE empresa_id = $1 AND cuenta_id = $2`,
    [h.empresaId, cuentaId, h.sedeId, rol],
  );
  return cuentaId;
}

describe('quién gestiona los dispositivos', () => {
  it('la base relee el permiso: el personal sin rol o en otra sede no marca, ve ni quita', async () => {
    const r = await dispositivos.inscribir(await ctxDe(hotel), 'Bar', null);
    if (!r.ok) throw new Error(r.error.codigo);
    const { id } = r.valor;
    const otro = await f.duenaInscrita();
    const ajeno = { ...(await ctxDe(otro)), sedeId: hotel.sedeId };
    expect(codigo(await dispositivos.inscribir(ajeno, 'Intruso', null))).toBe(
      'dispositivo.sin_permiso',
    );
    expect(await dispositivos.deSede(ajeno, null)).toEqual([]);
    expect(codigo(await dispositivos.quitar(ajeno, id))).toBe('dispositivo.no_encontrado');
    expect(codigo(await dispositivos.quitar(await ctxDe(otro), id))).toBe(
      'dispositivo.no_encontrado',
    );
    const sinRol = { ...(await ctxDe(hotel)), cuentaId: randomUUID() };
    expect(codigo(await dispositivos.quitar(sinRol, id))).toBe('dispositivo.no_encontrado');
  });

  it('quien administra una sede los gestiona en ella y no en otra; recepción, en ninguna', async () => {
    const [otraSede] = await sql(
      `INSERT INTO public.sedes (empresa_id, nombre, ciudad) VALUES ($1, 'Otra', 'Cali') RETURNING id`,
      [hotel.empresaId],
    );
    for (const [rol, propia] of [
      ['administrador', 'ok'],
      ['recepcion', 'dispositivo.sin_permiso'],
    ] as const) {
      const cuentaId = await miembroCon(hotel, rol);
      const ctx = { ...(await ctxDe(hotel)), cuentaId, sesionId: randomUUID() };
      expect(codigo(await dispositivos.inscribir(ctx, `De ${rol}`, null))).toBe(propia);
      const enOtra = { ...ctx, sedeId: otraSede?.id ?? '' };
      expect(codigo(await dispositivos.inscribir(enOtra, `De ${rol}`, null))).toBe(
        'dispositivo.sin_permiso',
      );
    }
  });
});
