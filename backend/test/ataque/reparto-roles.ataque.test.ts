import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { tipoCon } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { dar, MIAS, persona, REPARTO, reparto, rutaTarea } from './apoyo-reparto';
import { despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { entrarComo, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Ataques al rol «camarera» (#89): darlo por la API, subirse con él y mezclar roles de dos sedes. */
const { hotelA } = inject('entorno');
const S = hotelA.sedeId;
const P = hotelA.sedeSinRol;
const con =
  (token: string, sede = S) =>
  (metodo: string, ruta: string, cuerpo?: unknown) =>
    pedir(metodo, ruta, {
      cuerpo,
      cabeceras: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': sede },
    });
const roles = (sedeId: string, rol: RolSede) => ({ roles: [{ sedeId, rol }] });
const rutaRoles = (id: string) => `/api/v1/equipo/${id}/roles`;

usarIpsDesde(6656);
beforeAll(restaurarHoteles);
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('dar y subir de rol', () => {
  it('el administrador da «camarera» en su sede y no en otra', async () => {
    const { token } = await entrarComo('hotelA', ipNueva(), 'administrador');
    const alguien = await persona('recepcion');
    const admin = con(token);
    const enOtra = await admin('PUT', rutaRoles(alguien.miembroId), roles(P, 'camarera'));
    expect(enOtra.estado, enOtra.texto).toBe(403);
    const enLaSuya = await admin('PUT', rutaRoles(alguien.miembroId), roles(S, 'camarera'));
    expect(enLaSuya.estado, enLaSuya.texto).toBeLessThan(300);
    // Rige de inmediato, sin volver a entrar.
    expect((await alguien.llamar('GET', MIAS)).estado).toBe(200);
    expect((await alguien.llamar('GET', REPARTO)).estado).toBe(403);
  });

  it('ni la camarera ni el ama de llaves cambian roles ni invitan', async () => {
    const camarera = await persona('camarera');
    const ama = await persona('ama-de-llaves');
    for (const quien of [camarera, ama]) {
      const intentos = [
        await quien.llamar('PUT', rutaRoles(quien.miembroId), roles(S, 'administrador')),
        await quien.llamar('PUT', rutaRoles(camarera.miembroId), roles(S, 'ama-de-llaves')),
        await quien.llamar('POST', '/api/v1/equipo/invitaciones', {
          correo: 'ataque-invitada@gesthor.test',
          ...roles(S, 'camarera'),
        }),
      ];
      expect(intentos.map((r) => r.estado)).toEqual([403, 403, 403]);
    }
  });
});

describe('camarera en una sede y ama de llaves en otra', () => {
  it('cada rol vale solo en su sede', async () => {
    const mixta = await persona('camarera');
    const deP = await persona('camarera', 'hotelA', P);
    const deS = await persona('camarera');
    await consultar(
      `INSERT INTO roles_sede (empresa_id, sede_id, miembro_id, rol)
       SELECT empresa_id, $2, id, 'ama-de-llaves' FROM miembros WHERE id = $1`,
      [mixta.miembroId, P],
    );
    const enS = con(mixta.token);
    const enP = con(mixta.token, P);
    expect((await enS('GET', REPARTO)).estado).toBe(403);
    expect((await enS('GET', '/api/v1/habitaciones/estados')).estado).toBe(403);
    const visto = await enP('GET', REPARTO);
    expect(visto.estado, visto.texto).toBe(200);
    const personas = (visto.json?.personas as { miembroId: string }[]).map((p) => p.miembroId);
    expect(personas).toContain(deP.miembroId);
    expect(personas).not.toContain(deS.miembroId);
  });

  it('desde una sede no se marca la tarea de la otra', async () => {
    const mixta = await persona('camarera');
    const ama = await persona('ama-de-llaves');
    await consultar(
      `INSERT INTO roles_sede (empresa_id, sede_id, miembro_id, rol)
       SELECT empresa_id, $2, id, 'camarera' FROM miembros WHERE id = $1`,
      [mixta.miembroId, P],
    );
    const id = (await tipoCon(await como('dueno'), 1)).ids[0]!;
    await dar(ama.llamar, id, mixta.miembroId);
    const cuerpo = { estado: 'limpia', estadoVisto: 'sucia' };
    const desdeP = await con(mixta.token, P)('PUT', rutaTarea(id), cuerpo);
    expect(desdeP.estado, desdeP.texto).toBe(404);
    expect((await reparto(ama.llamar))[id]?.estado).toBe('sucia');
  });
});
