import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GestionarDispositivos } from '../../src/modulos/identidad/aplicacion/gestionar-dispositivos';
import { apoyoSegundoFactor, codigoDe, RED } from './apoyo-segundo-factor';
import { armarSesionesPg, codigo, solicitudPara } from './apoyo-sesiones';

/** Dispositivos compartidos (#203) con las funciones de 0023 y los roles de producción. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const f = apoyoSegundoFactor(s);
const dispositivos = new GestionarDispositivos(s.repos.dispositivos, s.secretos);

type Hotel = Awaited<ReturnType<typeof f.duenaInscrita>>;
let hotel: Hotel;
let personal: { correo: string };
beforeAll(async () => {
  hotel = await f.duenaInscrita();
  personal = await s.registrarPersonal(hotel.empresaId);
});

const sql = async <T extends Record<string, unknown>>(consulta: string, valores: unknown[]) =>
  (await s.admin.pool.query<T>(consulta, valores)).rows;
const sesionDe = async (token: string) => (await s.firmador?.verificar(token))?.sesionId ?? '';
const ctxDe = async (h: Hotel) => ({
  cuentaId: h.cuentaId,
  empresaId: h.empresaId,
  sedeId: h.sedeId,
  sesionId: await sesionDe(h.activado.acceso.token),
});
async function inscribir(nombre: string, anterior: string | null = null, h = hotel) {
  const r = await dispositivos.inscribir(await ctxDe(h), nombre, anterior);
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
}
const enCurso = async (token: string) => (await s.autenticar.ejecutar(token))?.dispositivo;
const envejecer = async (token: string, minutos: number) =>
  sql(
    `UPDATE plataforma.sesiones SET activa_en = now() - make_interval(mins => $2) WHERE id = $1`,
    [await sesionDe(token), minutos],
  );

describe('marcar un dispositivo', () => {
  it('guarda solo la huella, vence a los 90 días, ata la sesión de quien lo marca y deja el evento', async () => {
    const h = await f.duenaInscrita();
    const { id, token, venceEn } = await inscribir('Recepción', null, h);
    const [fila] = await sql<{ nombre: string; hash: string }>(
      `SELECT nombre, encode(hash_token, 'hex') AS hash FROM plataforma.dispositivos WHERE id = $1`,
      [id],
    );
    expect(fila?.nombre).toBe('Recepción');
    expect(fila?.hash).toHaveLength(64);
    expect(Buffer.from(fila?.hash ?? '', 'hex').toString()).not.toContain(token);
    expect(Math.round((venceEn.getTime() - Date.now()) / 86_400_000)).toBe(90);
    expect(await enCurso(h.activado.acceso.token)).toBe('Recepción');
    const eventos = await sql<{ carga: unknown; usuario_id: string }>(
      `SELECT carga, usuario_id FROM public.auditoria WHERE empresa_id = $1 AND tipo = $2`,
      [h.empresaId, 'identidad.dispositivo-inscrito'],
    );
    expect(eventos).toEqual([
      {
        carga: { dispositivoId: id, sedeId: h.sedeId, nombre: 'Recepción' },
        usuario_id: h.cuentaId,
      },
    ]);
  });

  it('volver a marcar el mismo navegador reemplaza al anterior, aunque repita el nombre', async () => {
    const h = await f.duenaInscrita();
    const primero = await inscribir('Caja', null, h);
    const segundo = await inscribir('caja', primero.token, h);
    const lista = await dispositivos.deSede(await ctxDe(h), segundo.token);
    expect(lista.map((d) => [d.id, d.nombre, d.esEste])).toEqual([[segundo.id, 'caja', true]]);
    expect(await enCurso(h.activado.acceso.token)).toBe('caja');
  });

  it('si la respuesta se perdió y no llegó la cookie, repetir el nombre retoma el mismo dispositivo', async () => {
    const h = await f.duenaInscrita();
    await inscribir('Caja', null, h);
    const segundo = await inscribir('Caja', null, h);
    const lista = await dispositivos.deSede(await ctxDe(h), segundo.token);
    expect(lista.map((d) => d.id)).toEqual([segundo.id]);
  });

  it('no repite nombres entre los vigentes y se detiene en 20, también en ráfaga', async () => {
    const h = await f.duenaInscrita();
    await inscribir('Caja', null, h);
    const ctx = { ...(await ctxDe(h)), sesionId: randomUUID() };
    expect(codigo(await dispositivos.inscribir(ctx, 'CAJA', null))).toBe(
      'dispositivo.nombre_repetido',
    );
    const rafaga = await Promise.all(
      Array.from({ length: 22 }, (_, n) => dispositivos.inscribir(ctx, `Tableta ${n}`, null)),
    );
    expect(rafaga.filter((r) => r.ok)).toHaveLength(19);
    expect(new Set(rafaga.filter((r) => !r.ok).map(codigo))).toEqual(new Set(['dispositivo.tope']));
  });
});

describe('cierre por falta de uso', () => {
  const entrar = (dispositivo: string | null) =>
    s.entrar({ ...solicitudPara(personal.correo), dispositivo });

  it('a los 15 minutos sin peticiones, más el minuto de margen, la sesión termina y tampoco se renueva', async () => {
    const { token } = await inscribir('Lobby');
    const sesion = await entrar(token);
    expect(await enCurso(sesion.acceso.token)).toBe('Lobby');
    await envejecer(sesion.acceso.token, 15);
    expect(await enCurso(sesion.acceso.token)).toBe('Lobby');
    // Esa petición contó como uso.
    await envejecer(sesion.acceso.token, 16);
    expect(await enCurso(sesion.acceso.token)).toBeUndefined();
    expect(codigo(await s.renovar.ejecutar(sesion.refresh))).toBe('sesion.invalida');
  });

  it('usarla la mantiene; renovar el token no cuenta como uso', async () => {
    const { token } = await inscribir('Piso 2');
    const sesion = await entrar(token);
    const activa = async () =>
      (
        await sql<{ hace: number }>(
          `SELECT extract(epoch FROM now() - activa_en)::int AS hace FROM plataforma.sesiones WHERE id = $1`,
          [await sesionDe(sesion.acceso.token)],
        )
      )[0]?.hace;
    await envejecer(sesion.acceso.token, 10);
    expect(codigo(await s.renovar.ejecutar(sesion.refresh))).toBe('ok');
    expect(await activa()).toBeGreaterThanOrEqual(600);
    // Lo que la app consulta sola (#81) sirve, pero no la mantiene.
    expect(await s.autenticar.ejecutar(sesion.acceso.token, false)).toMatchObject({
      dispositivo: 'Piso 2',
    });
    expect(await activa()).toBeGreaterThanOrEqual(600);
    await enCurso(sesion.acceso.token);
    expect(await activa()).toBeLessThan(30);
  });

  it('sin la cookie, con una falsa o de un dispositivo quitado, la sesión es normal', async () => {
    const { id, token } = await inscribir('Prestado');
    await dispositivos.quitar(await ctxDe(hotel), id);
    for (const cookie of [null, s.secretos.refresh(), token]) {
      const sesion = await entrar(cookie);
      expect(await enCurso(sesion.acceso.token)).toBeNull();
    }
  });

  it('entrar con el código de la app también ata la sesión', async () => {
    const h = await f.duenaInscrita();
    const { token } = await inscribir('Oficina', null, h);
    const r = await s.verificar.ejecutar({
      ...RED,
      desafio: await f.desafio(h.correo),
      codigo: { tipo: 'app', codigo: codigoDe(h.secreto) },
      dispositivo: token,
    });
    expect(r.ok && (await enCurso(r.valor.acceso.token))).toBe('Oficina');
  });
});

describe('quitar un dispositivo', () => {
  it('cierra las sesiones de ahí, conserva la de quien lo quita y deja el evento una sola vez', async () => {
    const h = await f.duenaInscrita();
    const { id, token } = await inscribir('Tableta', null, h);
    const { correo } = await s.registrarPersonal(h.empresaId);
    const deOtro = await s.entrar({ ...solicitudPara(correo), dispositivo: token });
    // Quien trabaja en dos hoteles entró aquí al otro: su límite vale, pero no ve el nombre ni la toca este hotel.
    const deOtroHotel = await s.entrar({ ...solicitudPara(personal.correo), dispositivo: token });
    expect(await enCurso(deOtroHotel.acceso.token)).toBe('Dispositivo compartido');
    const ctx = await ctxDe(h);
    expect(codigo(await dispositivos.quitar(ctx, id))).toBe('ok');
    expect(codigo(await dispositivos.quitar(ctx, id))).toBe('ok');
    expect(await enCurso(deOtro.acceso.token)).toBeUndefined();
    expect(await enCurso(deOtroHotel.acceso.token)).toBe('Dispositivo compartido');
    expect(await enCurso(h.activado.acceso.token)).toBeNull();
    const eventos = await sql(
      `SELECT 1 FROM public.auditoria WHERE empresa_id = $1 AND tipo = 'identidad.dispositivo-revocado'`,
      [h.empresaId],
    );
    expect(eventos).toHaveLength(1);
  });
});
