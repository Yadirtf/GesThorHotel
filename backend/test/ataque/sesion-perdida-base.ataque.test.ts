import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { FirmadorJose } from '../../src/modulos/identidad/infraestructura/firmador-jose';
import { llaveDeSemilla } from '../../src/modulos/identidad/infraestructura/llaves-ed25519';
import { otraApi, type OtraApi } from './apoyo-api-en-vivo';
import { cuentaDe } from './apoyo-auditoria';
import { entrarCon, renovar, sidDe } from './apoyo-dispositivos';
import { restaurarHoteles } from './apoyo-sedes';
import { comoRol, estadoYo, filaDe, motivo, pasan, renovada } from './apoyo-sesion-perdida';
import { usarIpsDesde } from './cliente';

/** La recuperación (#282, ADR-0040) para quien tuerce el token o ya tiene SQL con un rol de la API. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const EN_CURSO = 'SELECT * FROM plataforma.sesion_en_curso($1::uuid, true, $2::integer)';
const rotarCon = (columnas: string) =>
  `SELECT ${columnas} FROM plataforma.rotar_sesion(sha256($1::text::bytea), sha256($2::text::bytea))`;
const ROTAR = rotarCon('*');
const semilla = randomBytes(32).toString('hex');
let api: OtraApi;
let duena = '';
let ajena = '';

usarIpsDesde(63_000);
beforeAll(async () => {
  await restaurarHoteles();
  duena = await cuentaDe(hotelA.recepcion.miembroId);
  ajena = await cuentaDe(hotelB.recepcion.miembroId);
  api = await otraApi({ CLAVE_SESION: semilla });
});
afterAll(() => api?.apagar());

const entrar = () => entrarCon(hotelA.recepcion);
const nuevo = () => randomBytes(32).toString('base64url');

describe('el rot del token', () => {
  it('cambiado sin la llave: 401, y no confirma ni cierra', async () => {
    const s = await entrar();
    const perdida = await renovada(s.refresh);
    await pasan(s.token, 1);
    const buena = await renovada(s.refresh);
    const [cabeza, cuerpo, firma] = buena.token.split('.') as [string, string, string];
    const carga = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    for (const rot of [1, 0, 3, null, undefined, '2']) {
      const otro = Buffer.from(JSON.stringify({ ...carga, rot })).toString('base64url');
      expect(await estadoYo(`${cabeza}.${otro}.${firma}`), String(rot)).toBe(401);
    }
    expect(await filaDe(s.token)).toEqual({ motivo: null, confirmada: false, rotacion: 2 });
    expect(await estadoYo(perdida.token)).toBe(401);
    expect(await motivo(s.token)).toBe('reuso');
  });

  it('firmado pero absurdo: 401 sin 500; uno futuro no confirma', async () => {
    const s = await entrar();
    await renovada(s.refresh);
    const firmador = new FirmadorJose([llaveDeSemilla(semilla)]);
    const pedirCon = async (rotacion: unknown) => {
      const { token } = await firmador.firmar({
        cuentaId: duena,
        empresaId: hotelA.empresaId,
        sesionId: sidDe(s.token),
        metodo: 'pwd',
        rotacion: rotacion as number,
      });
      const r = await fetch(`${api.url}/api/v1/sesion/yo`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return r.status;
    };
    for (const rot of [0, -1, 1.5, 2 ** 31, 1e300, '1', '1; DROP', null, [1], { a: 1 }, true])
      expect(await pedirCon(rot), JSON.stringify(rot)).toBe(401);
    expect(await pedirCon(2 ** 31 - 1)).toBe(200);
    expect(await filaDe(s.token)).toEqual({ motivo: null, confirmada: false, rotacion: 1 });
    expect(await pedirCon(1)).toBe(200);
    expect((await filaDe(s.token)).confirmada).toBe(true);
  });
});

describe('gesthor_app con la sesión de otra persona', () => {
  it('ni la confirma ni la cierra, sin contexto o con el de otra cuenta', async () => {
    const s = await entrar();
    await renovada(s.refresh);
    await pasan(s.token, 1);
    await renovada(s.refresh);
    const antes = await filaDe(s.token);
    for (const [usuario, empresa] of [
      ['', ''],
      [ajena, hotelB.empresaId],
      [ajena, hotelA.empresaId],
    ])
      for (const rot of [0, 1, 2, 3, -1, null])
        await comoRol('gesthor_app', EN_CURSO, [sidDe(s.token), rot], usuario, empresa);
    expect(await filaDe(s.token)).toEqual(antes);
    // Con la cuenta dueña sí: la 1 es la que se dio por perdida.
    expect(
      await comoRol('gesthor_app', EN_CURSO, [sidDe(s.token), 1], duena, hotelA.empresaId),
    ).toEqual([]);
    expect(await motivo(s.token)).toBe('reuso');
  });
});

describe('roles de la base', () => {
  it('cada función, solo su rol; y nadie toca las columnas nuevas', async () => {
    const s = await entrar();
    const antes = await filaDe(s.token);
    const sid = sidDe(s.token);
    const todos = ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'];
    const casos: [string, unknown[], string][] = [
      [ROTAR, [s.refresh, nuevo()], 'gesthor_sesion'],
      ['SELECT plataforma.cerrar_sesion(sha256($1::text::bytea))', [s.refresh], 'gesthor_sesion'],
      [EN_CURSO, [sid, 1], 'gesthor_app'],
      ['UPDATE plataforma.sesiones SET confirmada = false WHERE id = $1', [sid], 'nadie'],
      ['UPDATE plataforma.sesiones SET hash_anterior = NULL WHERE id = $1', [sid], 'nadie'],
      ['SELECT hash_anterior FROM plataforma.sesiones WHERE id = $1', [sid], 'nadie'],
      ['DELETE FROM plataforma.refresh_usados WHERE sesion_id = $1', [sid], 'nadie'],
    ];
    for (const [sql, valores, permitido] of casos)
      for (const rol of todos.filter((r) => r !== permitido))
        expect(await comoRol(rol, sql, valores, duena), `${rol}: ${sql}`).toBe(SIN_PERMISO);
    expect(await filaDe(s.token)).toEqual(antes);
    for (const rol of todos)
      expect(await comoRol(rol, `SELECT pg_has_role('gesthor_identidad', 'MEMBER') AS es`)).toEqual(
        [{ es: false }],
      );
  });

  it('no se puede rotar hacia una cookie que ya existe', async () => {
    const [a, b] = [await entrar(), await entrar()];
    expect(await comoRol('gesthor_sesion', ROTAR, [a.refresh, b.refresh])).toBe('23505');
    for (const s of [a, b]) expect(await estadoYo(s.token)).toBe(200);
  });
});

describe('la API anterior sobre la base nueva', () => {
  it('sus consultas siguen sirviendo: renovar, comprobar con uno y dos argumentos, detectar el robo', async () => {
    const s = await entrar();
    const sid = sidDe(s.token);
    const [dos, tres] = [nuevo(), nuevo()];
    const vieja = rotarCon('resultado, sid, cuenta, empresa, metodo');
    expect(await comoRol('gesthor_sesion', vieja, [s.refresh, dos])).toEqual([
      { resultado: 'rotada', sid, cuenta: duena, empresa: hotelA.empresaId, metodo: 'pwd' },
    ]);
    for (const args of ['$1::uuid', '$1::uuid, true', '$1::uuid, false']) {
      const sql = `SELECT dispositivo, sede_dispositivo FROM plataforma.sesion_en_curso(${args})`;
      expect(await comoRol('gesthor_app', sql, [sid], duena, hotelA.empresaId), args).toHaveLength(
        1,
      );
    }
    expect((await filaDe(s.token)).confirmada).toBe(false);
    expect(await comoRol('gesthor_sesion', vieja, [dos, tres])).toMatchObject([
      { resultado: 'rotada' },
    ]);
    await pasan(s.token, 1);
    expect((await renovar(s.refresh)).estado).toBe(401);
    expect(await motivo(s.token)).toBe('reuso');
  });
});
