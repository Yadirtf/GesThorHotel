import { randomInt, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { OfrecerCompanias } from '../../src/modulos/companias/aplicacion/ofrecer-companias';
import { sql } from 'drizzle-orm';
import { codigo, pedido } from '../unitarias/huespedes/huespedes-en-memoria';
import { breves, casos, documento, filas, hotelConContacto, s } from './apoyo-huespedes';

/** La empresa del huésped (#92) sobre la base real: llave por hotel, permisos por columna y cambios a la vez. */
const c = casos();
const ofrecer = new OfrecerCompanias(breves);
let hotel: Awaited<ReturnType<typeof hotelConContacto>>;
let ajeno: typeof hotel;
beforeAll(async () => {
  hotel = await hotelConContacto();
  ajeno = await hotelConContacto();
});
const crearCompania = async (empresaId: string, razonSocial = 'Andinos', archivada = false) => {
  const id = randomUUID();
  await filas(
    `INSERT INTO companias (empresa_id, id, nit, razon_social, correo, archivada)
     VALUES ($1, $2, $3, $4, 'pagos@andinos.com', $5)`,
    [empresaId, id, String(randomInt(100_000_000, 999_999_999)), razonSocial, archivada],
  );
  return id;
};
const nuevo = async () => {
  const h = pedido({ documento: documento() });
  expect(codigo(await c.registrar.ejecutar(hotel.centro, h))).toBe('ok');
  return h.huespedId;
};
const poner = (id: string, companiaId: string | null, version: number, q = hotel.centro) =>
  c.asociar.ejecutar(q, id, { companiaId, version });
const guardada = async (id: string) =>
  (
    await filas<{ c: string | null }>('SELECT compania_id AS c FROM huespedes WHERE id = $1', [id])
  )[0]!.c;
const comoApp = (quien: Solicitante, consulta: ReturnType<typeof sql>) =>
  ejecutarEnEmpresa(s.app, contextoDe(quien), (tx) => tx.execute(consulta));

describe('la empresa del huésped sobre la base real', () => {
  it('se guarda para todas las sedes, y corregir otro dato la conserva', async () => {
    const [id, andinos] = [await nuevo(), await crearCompania(hotel.empresaId)];
    expect(codigo(await poner(id, andinos, 1))).toBe('ok');
    const editada = await c.editar.ejecutar(hotel.playa, id, { version: 2, nombres: 'Eva' });
    expect(editada).toMatchObject({ valor: { companiaId: andinos, version: 3 } });
    expect(await breves.leer(contextoDe(hotel.playa), andinos)).toMatchObject({
      razonSocial: 'Andinos',
      archivada: false,
    });
    expect(codigo(await poner(id, null, 3, hotel.playa))).toBe('ok');
    expect(await guardada(id)).toBeNull();
  });

  it('la de otro hotel no se encuentra, y la base tampoco la acepta', async () => {
    const [id, ajena] = [await nuevo(), await crearCompania(ajeno.empresaId)];
    expect(codigo(await poner(id, ajena, 1))).toBe('huesped.compania_no_encontrada');
    await expect(
      comoApp(hotel.centro, sql`UPDATE huespedes SET compania_id = ${ajena} WHERE id = ${id}`),
    ).rejects.toMatchObject({ cause: { constraint: 'huespedes_compania' } });
    const andinos = await crearCompania(hotel.empresaId);
    expect(codigo(await poner(id, andinos, 1, ajeno.centro))).toBe('huesped.no_encontrado');
  });

  it('al crear la ficha nadie la puede escribir', async () => {
    await expect(
      comoApp(
        hotel.centro,
        sql`INSERT INTO huespedes (empresa_id, id, nombres, telefono, compania_id)
            VALUES (public.app_empresa_id(), ${randomUUID()}, 'Ana', '+573001234567', NULL)`,
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('dos personas ponen una distinta a la vez: una gana y la otra se entera', async () => {
    const id = await nuevo();
    const [a, b] = [await crearCompania(hotel.empresaId), await crearCompania(hotel.empresaId)];
    const r = await Promise.all([poner(id, a, 1), poner(id, b, 1, hotel.playa)]);
    expect(r.map(codigo).sort()).toEqual(['huesped.version_vieja', 'ok']);
    expect(await guardada(id)).toBe(codigo(r[0]) === 'ok' ? a : b);
  });

  it('retirar la autorización a la vez: nunca queda a la vista', async () => {
    const andinos = await crearCompania(hotel.empresaId);
    for (let i = 0; i < 5; i += 1) {
      const id = await nuevo();
      const [puesta] = await Promise.all([
        poner(id, andinos, 1),
        c.autorizacion.ejecutar(hotel.playa, id, { decision: 'revocada', canal: 'presencial' }),
      ]);
      expect(['ok', 'huesped.sin_autorizacion']).toContain(codigo(puesta));
      expect(await c.buscar.consultar(hotel.centro, id)).toMatchObject({
        valor: { companiaId: null },
      });
    }
  });

  it('archivarla a la vez: queda asociada y archivada, sin traba', async () => {
    const [id, andinos] = [await nuevo(), await crearCompania(hotel.empresaId)];
    const [puesta] = await Promise.all([
      poner(id, andinos, 1),
      filas('UPDATE companias SET archivada = true WHERE id = $1', [andinos]),
    ]);
    // Si se archivó antes de leerla, se rechaza; si no, se conserva y la ficha dice que está archivada.
    expect(['ok', 'huesped.compania_archivada']).toContain(codigo(puesta));
    expect(await guardada(id)).toBe(codigo(puesta) === 'ok' ? andinos : null);
    expect(await breves.leer(contextoDe(hotel.centro), andinos)).toMatchObject({ archivada: true });
  });

  it('para elegir solo salen las activas del hotel, por el nombre o el NIT', async () => {
    const marca = `Zeta${randomInt(1e6)}`;
    const activa = await crearCompania(hotel.empresaId, `Transportes Ñandú ${marca}`);
    await crearCompania(hotel.empresaId, `Archivada ${marca}`, true);
    await crearCompania(ajeno.empresaId, `Ajena ${marca}`);
    const r = await ofrecer.ejecutar(hotel.centro, `${marca} nandu`);
    expect(r.companias.map((x) => x.companiaId)).toEqual([activa]);
    expect((await ofrecer.ejecutar(hotel.centro, marca)).companias).toHaveLength(1);
    const { nit } = r.companias[0]!;
    expect((await ofrecer.ejecutar(hotel.centro, nit)).companias).toEqual(r.companias);
  });
});
