import { type SQL, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import type { Transaccion } from '../../src/compartido/infraestructura/base-datos/transaccion';
import { buscarHuespedes } from '../../src/modulos/huespedes/infraestructura/leer-huespedes-pg';
import { codigo, CONTACTO, leido, pedido } from '../unitarias/huespedes/huespedes-en-memoria';
import { casos, filas, hotelConContacto, NUEVA, s, VIEJA } from './apoyo-huespedes';
import { contexto } from './rls/conexion-como-app';

const c = casos();
let hotel: Awaited<ReturnType<typeof hotelConContacto>>;
let ajeno: typeof hotel;
beforeAll(async () => {
  hotel = await hotelConContacto();
  ajeno = await hotelConContacto();
});
let cedula = 1_000_000_000;
const documento = () => ({ tipo: 'cc', numero: String((cedula += 1)) }) as const;
const nuevo = async (quien: Solicitante = hotel.centro) => {
  const h = pedido({ documento: documento() });
  expect(codigo(await c.registrar.ejecutar(quien, h))).toBe('ok');
  return h;
};
const encontrados = async (quien: Solicitante, texto: string, con = c) => {
  const r = await con.buscar.ejecutar(quien, texto);
  return r.ok ? r.valor.huespedes.map((h) => h.huespedId) : r.error.codigo;
};

describe('huéspedes sobre la base real', () => {
  it('el número no queda en ninguna tabla: ni en la ficha ni en los eventos', async () => {
    const h = await nuevo();
    const { numero } = h.documento!;
    const [ficha] = await filas<{ t: string; largo: number }>(
      'SELECT to_jsonb(h)::text AS t, octet_length(documento_cifrado) AS largo FROM huespedes h WHERE id = $1',
      [h.huespedId],
    );
    expect(ficha!.largo).toBe(38);
    expect(ficha!.t).not.toContain(numero);
    expect(ficha!.t).not.toContain(Buffer.from(numero).toString('hex'));
    const eventos = await filas<{ t: string }>(
      'SELECT to_jsonb(o)::text AS t FROM plataforma.outbox o WHERE empresa_id = $1',
      [hotel.empresaId],
    );
    expect(eventos.length).toBeGreaterThan(1);
    for (const { t } of eventos)
      expect(t).not.toMatch(new RegExp(`${numero}|Ana|3001234567|datos@`));
  });

  it('lo ven todas las sedes del hotel, y otro hotel no, aunque tenga la misma cédula', async () => {
    const h = await nuevo(hotel.centro);
    const { numero } = h.documento!;
    expect(await encontrados(hotel.playa, numero)).toEqual([h.huespedId]);
    expect(await encontrados(ajeno.centro, numero)).toEqual([]);
    expect(codigo(await c.buscar.consultar(ajeno.centro, h.huespedId))).toBe(
      'huesped.no_encontrado',
    );
    expect(codigo(await c.revelar.ejecutar(ajeno.centro, h.huespedId))).toBe(
      'huesped.no_encontrado',
    );
    const enElOtro = pedido({ huespedId: h.huespedId, documento: h.documento });
    expect(codigo(await c.registrar.ejecutar(ajeno.centro, enElOtro))).toBe('ok');
    const indices = await filas<{ i: string }>(
      "SELECT encode(documento_indice, 'hex') AS i FROM huespedes WHERE id = $1",
      [h.huespedId],
    );
    expect(new Set(indices.map((x) => x.i)).size).toBe(2);
  });

  it('altas a la vez: la misma petición crea una; el mismo documento en dos sedes, una sola ficha', async () => {
    const h = pedido({ documento: documento() });
    const iguales = await Promise.all(
      Array.from({ length: 6 }, () => c.registrar.ejecutar(hotel.centro, h)),
    );
    expect(iguales.map(codigo)).toEqual(Array(6).fill('ok'));
    const doc = documento();
    const distintas = await Promise.all(
      [hotel.centro, hotel.playa, hotel.centro, hotel.playa].map((q) =>
        c.registrar.ejecutar(q, pedido({ documento: doc })),
      ),
    );
    expect(distintas.map(codigo).sort()).toEqual([
      ...Array<string>(3).fill('huesped.documento_en_uso'),
      'ok',
    ]);
    const [n] = await filas<{ n: number }>(
      'SELECT count(*)::int AS n FROM autorizaciones_huesped WHERE huesped_id = $1',
      [h.huespedId],
    );
    expect(n!.n).toBe(1);
  });

  it('dos correcciones con la misma versión: una gana; un documento de otra ficha no se toma', async () => {
    const [ana, eva] = [await nuevo(), await nuevo()];
    const r = await Promise.all(
      ['Uno', 'Dos'].map((nombres) =>
        c.editar.ejecutar(hotel.centro, ana.huespedId, { version: 1, nombres }),
      ),
    );
    expect(r.map(codigo).sort()).toEqual(['huesped.version_vieja', 'ok']);
    const robar = { version: 2, documento: eva.documento };
    expect(codigo(await c.editar.ejecutar(hotel.centro, ana.huespedId, robar))).toBe(
      'huesped.documento_en_uso',
    );
    expect(await encontrados(hotel.centro, ana.documento!.numero)).toEqual([ana.huespedId]);
  });

  it('retirar a la vez que se corrige: nadie cambia una ficha ya bloqueada', async () => {
    for (let i = 0; i < 5; i += 1) {
      const h = await nuevo();
      const retiros = Array.from({ length: 3 }, () =>
        c.autorizacion.ejecutar(hotel.centro, h.huespedId, {
          decision: 'revocada',
          canal: 'presencial',
        }),
      );
      const cambio = c.editar.ejecutar(hotel.playa, h.huespedId, { version: 1, nombres: 'Eva' });
      expect((await Promise.all(retiros)).map(codigo)).toEqual(['ok', 'ok', 'ok']);
      expect(['ok', 'huesped.sin_autorizacion']).toContain(codigo(await cambio));
      const decisiones = await filas(
        'SELECT numero FROM autorizaciones_huesped WHERE huesped_id = $1',
        [h.huespedId],
      );
      expect(decisiones).toHaveLength(2);
    }
  });

  it('tras rotar la llave se encuentra y se lee lo anterior, y no se duplica', async () => {
    const h = await nuevo();
    const rotada = casos([NUEVA, VIEJA]);
    const { numero } = h.documento!;
    expect(await encontrados(hotel.centro, numero, rotada)).toEqual([h.huespedId]);
    expect(await rotada.revelar.ejecutar(hotel.centro, h.huespedId)).toMatchObject({
      valor: { numero },
    });
    expect(codigo(await rotada.registrar.ejecutar(hotel.centro, h))).toBe('ok');
    const otra = pedido({ documento: h.documento });
    expect(codigo(await rotada.registrar.ejecutar(hotel.centro, otra))).toBe(
      'huesped.documento_en_uso',
    );
  });

  it('si no se puede dejar constancia, el número no se muestra', async () => {
    const h = await nuevo();
    const lectura = {
      ...hotel.centro,
      acceso: { ...hotel.centro.acceso, soloLectura: true },
    } as Solicitante;
    await expect(c.revelar.ejecutar(lectura, h.huespedId)).rejects.toThrow();
  });

  it('dos cambios de contacto a la vez: uno queda y el otro se entera', async () => {
    const r = await Promise.all(
      ['a@hotel.com', 'b@hotel.com'].map((correo) =>
        c.contacto.definir(ajeno.centro, { ...CONTACTO, correo }),
      ),
    );
    const codigos = r.map(codigo).sort();
    expect([
      ['contacto.cambio_reciente', 'ok'],
      ['ok', 'ok'],
    ]).toContainEqual(codigos);
    const vigente = await c.contacto.consultar(ajeno.centro);
    expect(vigente.responsable).toMatchObject({ numero: codigos[0] === 'ok' ? 3 : 2 });
    const conViejo = pedido({ documento: documento(), autorizacion: leido() });
    expect(codigo(await c.registrar.ejecutar(ajeno.centro, conViejo))).toBe(
      'autorizacion.version_vieja',
    );
  });

  it('buscar usa los índices aunque haya muchos huéspedes', async () => {
    await s.admin.pool.query(
      `INSERT INTO huespedes (empresa_id, id, nombres, telefono)
       SELECT $1, gen_random_uuid(), 'Relleno', '+57310' || lpad(g::text, 7, '0') FROM generate_series(1, 5000) g`,
      [hotel.empresaId],
    );
    await s.admin.pool.query('ANALYZE huespedes');
    const { sedeActivaId } = hotel.centro.acceso;
    const lectura = contexto(hotel.empresaId, sedeActivaId, [sedeActivaId], true);
    const plan = await ejecutarEnEmpresa(s.app, lectura, async (tx) => {
      const consultas: SQL[] = [];
      const espia = {
        execute: (consulta: SQL) => {
          consultas.push(consulta);
          return Promise.resolve({ rows: [] });
        },
      } as unknown as Transaccion;
      await buscarHuespedes(espia, { indices: [Buffer.alloc(32)], telefono: '+573100000001' }, 11);
      const { rows } = await tx.execute(sql`EXPLAIN ${consultas[0]}`);
      return JSON.stringify(rows);
    });
    expect(plan).toContain('huespedes_por_telefono');
    expect(plan).toContain('huespedes_documento_unico');
    expect(plan).not.toContain('Seq Scan on huespedes');
  });
});
