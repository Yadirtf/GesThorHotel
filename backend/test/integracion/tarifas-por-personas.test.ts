import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { CambiarTarifasBase } from '../../src/modulos/tarifas/aplicacion/cambiar-tarifas-base';
import { ConsultarTarifas } from '../../src/modulos/tarifas/aplicacion/consultar-tarifas';
import { GestionarTemporadas } from '../../src/modulos/tarifas/aplicacion/gestionar-temporadas';
import { RepositorioTarifasPg } from '../../src/modulos/tarifas/infraestructura/repositorio-tarifas-pg';
import { aPrecios } from '../../src/modulos/tarifas/presentacion/esquemas-tarifas';
import { codigo, type Hotel, hotelNuevo, s, tipoNuevo, tipos } from './apoyo-habitaciones';

/** Precio según las personas sobre la base real (#194): permisos por columna, restricciones y despliegue. */
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const repositorio = new RepositorioTarifasPg(ejecutor);
const reloj = { ahora: () => new Date() };
const base = new CambiarTarifasBase(repositorio, reloj);
const temporadas = new GestionarTemporadas(repositorio, reloj);
const consultar = new ConsultarTarifas(repositorio, reloj);
const SEGUN = { una: '90000', adicional: { incluidas: 2, precio: '40000' } };

let hotel: Hotel;
beforeAll(async () => {
  hotel = await hotelNuevo();
});
const crearTipo = async () => {
  const t = tipoNuevo();
  expect(codigo(await tipos.crear(hotel.centro, t))).toBe('ok');
  return t.tipoId;
};
const filas = async (tabla: string, tipoId: string) =>
  (
    await s.admin.pool.query(
      `SELECT precio, precio_una, personas_incluidas, precio_adicional FROM ${tabla} WHERE tipo_id = $1`,
      [tipoId],
    )
  ).rows as unknown[];

describe('precio según las personas en PostgreSQL', () => {
  it('guarda y lee el esquema exacto, junto a uno fijo; volver a fijo no deja restos', async () => {
    const [segun, fijo] = [await crearTipo(), await crearTipo()];
    const precios = [
      { tipoId: segun, precio: '120000', porPersonas: SEGUN },
      { tipoId: fijo, precio: '200000' },
    ];
    expect(codigo(await base.ejecutar(hotel.centro, precios))).toBe('ok');
    const temporada = {
      temporadaId: randomUUID() as string,
      nombre: 'Fin de año',
      desde: '2030-12-15',
      hasta: '2031-01-15',
      precios: [
        {
          tipoId: segun,
          precio: '60000',
          porPersonas: { una: null, adicional: { incluidas: 1, precio: '60000' } },
        },
        { tipoId: fijo, precio: '250000', porPersonas: null },
      ],
    };
    expect(codigo(await temporadas.crear(hotel.centro, temporada))).toBe('ok');
    expect(codigo(await temporadas.crear(hotel.centro, temporada))).toBe('ok');
    const leido = await consultar.ejecutar(hotel.centro);
    expect(aPrecios(leido.base)).toEqual(
      expect.arrayContaining([
        {
          tipoId: segun,
          precio: '120000.00',
          porPersonas: { una: '90000.00', adicional: { incluidas: 2, precio: '40000.00' } },
        },
        { tipoId: fijo, precio: '200000.00', porPersonas: null },
      ]),
    );
    expect(aPrecios(leido.temporadas[0]!.precios)).toContainEqual({
      tipoId: segun,
      precio: '60000.00',
      porPersonas: { una: null, adicional: { incluidas: 1, precio: '60000.00' } },
    });
    const aFijo = [{ tipoId: segun, precio: '120000', porPersonas: null }];
    expect(codigo(await base.ejecutar(hotel.centro, aFijo))).toBe('ok');
    const vacio = { precio_una: null, personas_incluidas: null, precio_adicional: null };
    expect(await filas('tarifas_base', segun)).toEqual([{ precio: '120000.00', ...vacio }]);
  });

  it('una app anterior no borra el esquema, tampoco si llega a la vez que se configura', async () => {
    const tipoId = await crearTipo();
    const vieja = [{ tipoId, precio: '130000' }];
    for (let i = 0; i < 5; i += 1) {
      const [nueva] = await Promise.all([
        base.ejecutar(hotel.centro, [{ tipoId, precio: `${121 + i}000`, porPersonas: SEGUN }]),
        base.ejecutar(hotel.centro, vieja),
      ]);
      expect(codigo(nueva)).toBe('ok');
    }
    expect(codigo(await base.ejecutar(hotel.centro, vieja))).toBe('tarifa.cobra_por_personas');
    expect(await filas('tarifas_base', tipoId)).toMatchObject([{ precio_una: '90000.00' }]);
    const t = {
      temporadaId: randomUUID() as string,
      nombre: 'Puente',
      desde: '2033-01-01',
      hasta: '2033-01-02',
      precios: vieja,
    };
    expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('tarifa.cobra_por_personas');
  });

  it('la API anterior sigue escribiendo mientras se despliega', async () => {
    const tipoId = await crearTipo();
    const { acceso, cuentaId, empresaId } = hotel.centro;
    const contexto = {
      empresaId,
      usuarioId: cuentaId,
      sedeActivaId: acceso.sedeActivaId,
      sedesPermitidas: [acceso.sedeActivaId],
    } as unknown as Parameters<EjecutorEmpresa['ejecutar']>[0];
    for (const precio of ['120000', '130000']) {
      await ejecutor.ejecutar(contexto, (tx) =>
        tx.execute(sql`INSERT INTO tarifas_base (empresa_id, sede_id, tipo_id, precio)
          VALUES (public.app_empresa_id(), public.app_sede_id(), ${tipoId}, ${precio})
          ON CONFLICT (empresa_id, sede_id, tipo_id) DO UPDATE SET precio = excluded.precio`),
      );
    }
    expect(await filas('tarifas_base', tipoId)).toMatchObject([
      { precio: '130000.00', precio_una: null },
    ]);
  });

  it('la base rechaza lo que el dominio no debería dejar pasar', async () => {
    const tipoId = await crearTipo();
    const temporada = {
      temporadaId: randomUUID() as string,
      nombre: 'Reyes',
      desde: '2034-01-01',
      hasta: '2034-01-02',
      precios: [{ tipoId, precio: '120000' }],
    };
    await base.ejecutar(hotel.centro, [{ tipoId, precio: '120000' }]);
    expect(codigo(await temporadas.crear(hotel.centro, temporada))).toBe('ok');
    const malos: readonly [string, string][] = [
      ['precio_una = 120000', 'precio_una'],
      ['precio_una = 999', 'precio_una'],
      ['precio_una = 90000.50', 'precio_una'],
      ['precio_una = 90000, personas_incluidas = 1, precio_adicional = 40000', 'precio_una'],
      ['personas_incluidas = 2', 'adicional'],
      ['precio_adicional = 40000', 'adicional'],
      ['personas_incluidas = 0, precio_adicional = 40000', 'adicional'],
      ['personas_incluidas = 20, precio_adicional = 40000', 'adicional'],
      ["personas_incluidas = 2, precio_adicional = 'NaN'", 'adicional'],
    ];
    for (const tabla of ['tarifas_base', 'precios_temporada']) {
      for (const [cambio, cual] of malos) {
        await expect(
          s.admin.pool.query(`UPDATE ${tabla} SET ${cambio} WHERE tipo_id = $1`, [tipoId]),
          cambio,
        ).rejects.toMatchObject({ constraint: `${tabla}_${cual}` });
      }
    }
  });
});
