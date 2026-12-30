import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import {
  con,
  deDispositivo,
  DISPOSITIVOS,
  entrarCon,
  envejecer,
  type Marcado,
  marcado,
  renovar,
  type Sesion,
  sidDe,
  yo,
} from './apoyo-dispositivos';
import { marcar, rutaEstado, sinRastro, TABLERO } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** El tablero en un dispositivo compartido (#81, #203): mirar no alarga la sesión; cambiar, sí. */
const { hotelA, hotelB } = inject('entorno');
let dueno: Sesion;
let caja: Marcado;
let luis: Persona;
let sesion: Sesion;
let tipo: TipoSembrado;

usarIpsDesde(28);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  tipo = await tipoCon(await como('administrador'), 3);
  dueno = await entrarCon(hotelA);
  caja = await marcado(dueno.token);
  luis = await personaConPin();
  sesion = await abrirConPin(caja.cookie, luis);
});
afterAll(async () => {
  await limpiarPines();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
  await restaurarHoteles();
});

/** La base espera 16 minutos porque anota el uso por minutos (0023). Hace cuántos segundos se usó la sesión por última vez. */
const sinUsoDe = async (token: string): Promise<number> =>
  (
    await consultar<{ hace: number }>(
      'SELECT extract(epoch FROM now() - activa_en)::int AS hace FROM plataforma.sesiones WHERE id = $1',
      [sidDe(token)],
    )
  )[0]!.hace;
const ver = (token: string) => con(token, 'GET', TABLERO);

describe('mirar no cuenta como uso', () => {
  it('ni una vez, ni en ráfaga, ni con 304, HEAD o rechazos: a los 16 minutos muere', async () => {
    for (const s of [sesion, await entrarCon(hotelA.recepcion, deDispositivo(caja.cookie))]) {
      await envejecer(s.token, 14);
      const primera = await ver(s.token);
      sinRastro(primera, 200, 'mirar');
      const cabeceras = {
        Authorization: `Bearer ${s.token}`,
        'X-Gesthor-Sede': hotelA.sedeId,
        'If-None-Match': String(primera.cabeceras.etag),
      };
      const desde = ipNueva();
      expect((await pedir('GET', TABLERO, { cabeceras, desde })).estado).toBe(304);
      expect((await pedir('HEAD', TABLERO, { cabeceras, desde })).estado).toBeLessThan(400);
      await Promise.all(Array.from({ length: 10 }, () => ver(s.token)));
      expect((await con(s.token, 'GET', TABLERO, hotelB.sedeId)).estado).toBe(403);
      expect(await sinUsoDe(s.token)).toBeGreaterThanOrEqual(14 * 60);
      await envejecer(s.token, 16.1);
      for (const r of [
        await ver(s.token),
        await marcar(conToken(s.token, hotelA.sedeId), tipo.ids[0]!, 'limpia'),
      ])
        sinRastro(r, 401, 'vencida');
      expect((await renovar(s.refresh)).estado).toBe(401);
    }
    sesion = await abrirConPin(caja.cookie, luis);
  });

  it('renovar el token y seguir mirando tampoco la alarga', async () => {
    let { token, refresh } = await abrirConPin(caja.cookie, luis);
    await envejecer(token, 13);
    for (let i = 0; i < 3; i += 1) {
      const r = await renovar(refresh, { Authorization: `Bearer ${token}` });
      expect(r.estado, r.texto).toBe(200);
      token = r.json?.tokenAcceso as string;
      refresh = r.refresh!;
      sinRastro(await ver(token), 200, 'tras renovar');
    }
    expect(await sinUsoDe(token)).toBeGreaterThanOrEqual(13 * 60);
  });

  it('cambiar un estado sí cuenta, aunque ya estuviera así', async () => {
    for (const visto of ['sucia', 'sucia'] as const) {
      await envejecer(sesion.token, 14);
      const llamar = conToken(sesion.token, hotelA.sedeId);
      sinRastro(await marcar(llamar, tipo.ids[0]!, 'limpia', visto), 204, 'marcar con PIN');
      expect(await sinUsoDe(sesion.token)).toBeLessThan(30);
    }
  });
});

describe('la excepción no se puede usar en otra ruta', () => {
  it('toda otra ruta con sesión del contrato cuenta como uso; solo lo que la app repite sola no', async () => {
    const { paths } = JSON.parse(readFileSync('openapi.json', 'utf8')) as {
      paths: Record<string, Record<string, { security?: unknown }>>;
    };
    const noCuentan: string[] = [];
    let probadas = 0;
    // Con PIN: las que piden contraseña se rechazan después de la guarda de sesión, sin hacer nada.
    for (const [plantilla, metodos] of Object.entries(paths))
      for (const metodo of Object.keys(metodos)) {
        if (metodos[metodo]?.security === undefined) continue;
        probadas += 1;
        await envejecer(sesion.token, 5);
        const ruta = plantilla.replace(/\{\w+\}/g, luis.miembroId);
        const r = await con(sesion.token, metodo.toUpperCase(), ruta);
        expect(r.estado, `${metodo} ${ruta}`).not.toBe(401);
        if ((await sinUsoDe(sesion.token)) > 60) noCuentan.push(`${metodo} ${plantilla}`);
      }
    expect(probadas).toBeGreaterThan(45);
    expect(noCuentan.sort()).toEqual([
      'get /api/v1/calendario',
      'get /api/v1/disponibilidad',
      `get ${TABLERO}`,
      'get /api/v1/habitaciones/importaciones/ultima',
      'get /api/v1/habitaciones/importaciones/{importacionId}',
      'get /api/v1/limpieza/mis-tareas',
      'get /api/v1/limpieza/reparto',
      'post /api/v1/sesion/confirmar',
    ]);
  });

  it('ni disfrazando la ruta, el método o las cabeceras', async () => {
    const cabeceras = {
      Authorization: `Bearer ${sesion.token}`,
      'X-Gesthor-Sede': hotelA.sedeId,
      'X-HTTP-Method-Override': 'GET',
      'X-Original-URL': TABLERO,
      'X-Rewrite-URL': TABLERO,
    };
    for (const [metodo, ruta] of [
      ['PUT', `${rutaEstado(tipo.ids[1]!)}?_method=GET`],
      ['GET', `/api/v1/politicas?ruta=${TABLERO}`],
      ['GET', '/api/v1/reservas#/habitaciones/estados'],
      ['GET', '/api/v1/sesion/yo'],
    ] as const) {
      await envejecer(sesion.token, 5);
      const cuerpo = metodo === 'PUT' ? { estado: 'limpia', estadoVisto: 'sucia' } : undefined;
      const r = await pedir(metodo, ruta, { cabeceras, cuerpo, desde: ipNueva() });
      expect(r.estado, `${metodo} ${ruta}`).toBeLessThan(300);
      expect(await sinUsoDe(sesion.token), `${metodo} ${ruta}`).toBeLessThan(60);
    }
  });
});

describe('sesión con PIN', () => {
  it('solo en la sede del dispositivo y con los permisos de su rol', async () => {
    const playa = conToken(sesion.token, hotelA.sedeSinRol);
    sinRastro(await playa('GET', TABLERO), 403, 'otra sede');
    const llamar = conToken(sesion.token, hotelA.sedeId);
    sinRastro(await marcar(llamar, tipo.ids[2]!, 'inspeccionada'), 403, 'inspeccionar');
    sinRastro(await marcar(llamar, tipo.ids[2]!, 'fuera-de-servicio'), 204, 'marcar');
  });

  it('quitar el dispositivo corta el tablero al instante, aunque no cuente como uso', async () => {
    const quitar = `${DISPOSITIVOS}/${caja.id}/revocar`;
    expect((await con(dueno.token, 'POST', quitar)).estado).toBe(204);
    sinRastro(await ver(sesion.token), 401, 'revocado');
    expect((await yo(sesion.token)).estado).toBe(401);
  });
});
