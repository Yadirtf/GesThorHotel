import { randomUUID } from 'node:crypto';
import { CODIGO_NUCLEO } from '@gesthor/catalogo';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { MODULO_DE_PERMISO, type Permiso } from '../../src/compartido/dominio/permisos';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { SIN_TRAZA } from './apoyo-invitaciones';
import { restaurarHoteles, tokenDe } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/**
 * Ataques a los módulos de mi acceso (#68). Lo esperado sale de los permisos y de lo sembrado en cada sede: hoy es
 * una lista vacía (todo es del núcleo) y, cuando un permiso pase a un módulo opcional, la prueba lo exige sola.
 */
usarIpsDesde(150);
const { hotelA, hotelB } = inject('entorno');
const RUTA = '/api/v1/mi-acceso';
const PERSONAS = ['dueno', 'administrador', 'recepcion'] as const;
const pago = `ataque-${randomUUID()}`;
const admin = conectarBasePrueba();

type Sede = {
  sedeId: string;
  permisos: Permiso[];
  modulos: { codigo: string; estado: string }[];
};
/** Cada sede con módulos distintos: si uno aparece donde no va, se nota. */
const SEMBRADOS: Readonly<Record<string, readonly string[]>> = {
  [hotelA.sedeId]: ['servicios'],
  [hotelA.sedeSinRol]: ['lavanderia'],
  [hotelB.sedeId]: ['lavanderia', 'servicios'],
};

const sedesDe = (r: Respuesta) => (r.json?.sedes ?? []) as Sede[];
const leer = async (
  quien: (typeof PERSONAS)[number],
  hotel: 'hotelA' | 'hotelB' = 'hotelA',
  extra: Record<string, string> = {},
  consulta = '',
) =>
  pedir('GET', `${RUTA}${consulta}`, {
    desde: ipNueva(),
    cabeceras: { Authorization: `Bearer ${await tokenDe(quien, hotel)}`, ...extra },
  });

const revisar = (vistas: Sede[], caso: string): void => {
  for (const sede of vistas) {
    const usa = new Set<string>(sede.permisos.map((p) => MODULO_DE_PERMISO[p]));
    usa.delete(CODIGO_NUCLEO);
    const esperados = (SEMBRADOS[sede.sedeId] ?? []).filter((m) => usa.has(m));
    expect(sede.modulos.map((m) => m.codigo).sort(), `${caso} ${sede.sedeId}`).toEqual(esperados);
  }
};

beforeAll(async () => {
  for (const { empresaId, sedeId, sedeSinRol } of [hotelA, hotelB]) {
    for (const sede of [sedeId, sedeSinRol]) {
      for (const modulo of SEMBRADOS[sede] ?? []) {
        await admin.pool.query(
          `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, pago_ref, actor_id)
           VALUES ($1, $2, $3, 'otorgar', 'suscripcion', now() - interval '1 day', $4, $5)`,
          [empresaId, sede, modulo, pago, randomUUID()],
        );
      }
    }
  }
});

afterAll(async () => {
  await admin.pool.query('DELETE FROM movimientos_derecho WHERE pago_ref = $1', [pago]);
  await restaurarHoteles();
  await admin.pool.end();
});

describe('mi acceso: módulos por sede y rol', () => {
  it('cada persona ve solo sus sedes, y en cada una solo lo contratado que usan sus permisos', async () => {
    for (const hotel of ['hotelA', 'hotelB'] as const) {
      const { sedeId, sedeSinRol } = inject('entorno')[hotel];
      for (const quien of PERSONAS) {
        const r = await leer(quien, hotel);
        expect(r.estado).toBe(200);
        const suyas = quien === 'dueno' ? [sedeId, sedeSinRol] : [sedeId];
        const vistas = sedesDe(r);
        expect(vistas.map((s) => s.sedeId).sort()).toEqual([...suyas].sort());
        revisar(vistas, `${hotel} ${quien}`);
      }
    }
  });

  it('administrador en una sede y recepción en otra: en cada una, solo los módulos de ese rol', async () => {
    const enPlaya = [hotelA.empresaId, hotelA.administrador.miembroId, hotelA.sedeSinRol];
    await admin.pool.query(
      "INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')",
      enPlaya,
    );
    try {
      const vistas = sedesDe(await leer('administrador'));
      expect(vistas.map((s) => s.sedeId).sort()).toEqual([hotelA.sedeId, hotelA.sedeSinRol].sort());
      revisar(vistas, 'administrador con dos roles');
    } finally {
      await admin.pool.query(
        'DELETE FROM roles_sede WHERE empresa_id = $1 AND miembro_id = $2 AND sede_id = $3',
        enPlaya,
      );
    }
  });

  it('ni la cabecera de sede ni la consulta cambian la respuesta', async () => {
    const limpia = await leer('recepcion');
    for (const sede of [hotelB.sedeId, hotelA.sedeSinRol, '*', "' OR 1=1--", '__proto__']) {
      const r = await leer('recepcion', 'hotelA', { 'X-Gesthor-Sede': sede });
      expect([r.estado, r.json], sede).toEqual([200, limpia.json]);
    }
    for (const consulta of [
      `?sedeId=${hotelB.sedeId}&empresaId=${hotelB.empresaId}`,
      `?cuentaId=${hotelA.miembroId}&rol=dueno&esDueno=true`,
      '?modulos[]=lavanderia&modulos[__proto__][x]=1&sedeId=a&sedeId=b',
      `?x=%00%ff${'a'.repeat(4000)}`,
    ]) {
      const r = await leer('recepcion', 'hotelA', {}, consulta);
      expect([r.estado, r.json], consulta.slice(0, 60)).toEqual([200, limpia.json]);
    }
  });

  it('una sede desactivada se va con sus módulos, y las demás quedan igual', async () => {
    const estado = (valor: string) =>
      admin.pool.query('UPDATE sedes SET estado = $1 WHERE id = $2', [valor, hotelA.sedeSinRol]);
    const antes = sedesDe(await leer('dueno'));
    await estado('inactiva');
    try {
      const r = await leer('dueno', 'hotelA', { 'X-Gesthor-Sede': hotelA.sedeSinRol });
      expect(sedesDe(r)).toEqual(antes.filter((s) => s.sedeId !== hotelA.sedeSinRol));
    } finally {
      await estado('activa');
    }
  });
});

describe('mi acceso: sesión y caché', () => {
  it('sin token, con uno alterado o sin firma: 401 y ningún dato', async () => {
    const [cabeza, carga, firma] = (await tokenDe('recepcion')).split('.') as [
      string,
      string,
      string,
    ];
    const datos = JSON.parse(Buffer.from(carga, 'base64url').toString()) as object;
    const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const deB = b64(
      JSON.parse(JSON.stringify(datos).replaceAll(hotelA.empresaId, hotelB.empresaId)) as object,
    );
    const vencido = b64({ ...datos, exp: 1 });
    for (const token of [
      null,
      `${cabeza}.${deB === carga ? vencido : deB}.${firma}`,
      `${cabeza}.${vencido}.${firma}`,
      `${b64({ alg: 'none', typ: 'JWT' })}.${carga}.`,
    ]) {
      const r = await pedir('GET', RUTA, {
        desde: ipNueva(),
        cabeceras: {
          'X-Gesthor-Sede': hotelA.sedeId,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      expect(r.estado).toBe(401);
      expect(r.texto).not.toMatch(/sedeId|modulos|permisos/);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
  });

  it('nadie la guarda en caché: no-store, y el ETag de una persona no sirve a otra', async () => {
    const deA = await leer('dueno', 'hotelA', deLaApp());
    expect(deA.cabeceras['cache-control']).toBe('no-store');
    const etag = String(deA.cabeceras.etag ?? '*');
    const deB = await leer('dueno', 'hotelB', { 'If-None-Match': etag });
    expect(deB.texto).not.toContain(hotelA.sedeId);
    if (deA.cabeceras.etag) expect(deB.estado).toBe(200);
  });

  it('30 lecturas mezcladas en paralelo no cruzan hoteles ni personas', async () => {
    const casos = Array.from({ length: 30 }, (_, i) => ({
      quien: PERSONAS[i % 3]!,
      hotel: i % 2 ? ('hotelA' as const) : ('hotelB' as const),
    }));
    const solas = new Map<string, unknown>();
    for (const { quien, hotel } of casos.slice(0, 6)) {
      solas.set(`${hotel}/${quien}`, (await leer(quien, hotel)).json);
    }
    const juntas = await Promise.all(casos.map(({ quien, hotel }) => leer(quien, hotel)));
    juntas.forEach((r, i) => {
      const { quien, hotel } = casos[i]!;
      expect([r.estado, r.json]).toEqual([200, solas.get(`${hotel}/${quien}`)]);
    });
  });
});
