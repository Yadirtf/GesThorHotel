import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { CambiarTarifasBase } from '../../src/modulos/tarifas/aplicacion/cambiar-tarifas-base';
import { ConsultarTarifas } from '../../src/modulos/tarifas/aplicacion/consultar-tarifas';
import { GestionarTemporadas } from '../../src/modulos/tarifas/aplicacion/gestionar-temporadas';
import { RepositorioTarifasPg } from '../../src/modulos/tarifas/infraestructura/repositorio-tarifas-pg';
import { codigo, type Hotel, hotelNuevo, s, tipoNuevo, tipos } from './apoyo-habitaciones';

/** Tarifas sobre la base real (#71): RLS, restricción de cruces, dinero exacto y cascada del tipo. */
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const repositorio = new RepositorioTarifasPg(ejecutor);
const reloj = { ahora: () => new Date() };
const base = new CambiarTarifasBase(repositorio, reloj);
const temporadas = new GestionarTemporadas(repositorio, reloj);
const consultar = new ConsultarTarifas(repositorio, reloj);

let hotel: Hotel;
const crearTipo = async (en = hotel.centro) => {
  const t = tipoNuevo();
  expect(codigo(await tipos.crear(en, t))).toBe('ok');
  return t.tipoId;
};
const pedida = (tipoId: string, desde: string, hasta: string) => ({
  temporadaId: randomUUID() as string,
  nombre: 'Fin de año',
  desde,
  hasta,
  precios: [{ tipoId, precio: '180000' }],
});
beforeAll(async () => {
  hotel = await hotelNuevo();
});

describe('tarifas en PostgreSQL', () => {
  it('guarda, cambia y lee montos y fechas exactos', async () => {
    const [uno, dos] = [await crearTipo(), await crearTipo()];
    const t = pedida(uno, '2026-12-15', '2027-01-15');
    const precios = [uno, dos].map((tipoId) => ({ tipoId, precio: '100000000' }));
    expect(codigo(await base.ejecutar(hotel.centro, precios))).toBe('ok');
    expect(codigo(await base.ejecutar(hotel.centro, [{ tipoId: uno, precio: '1000' }]))).toBe('ok');
    expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('ok');
    expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('ok');
    const cambio = await temporadas.editar(hotel.centro, t.temporadaId, {
      hasta: '2027-01-10',
      precios: [
        { tipoId: uno, precio: null },
        { tipoId: dos, precio: '250000' },
      ],
    });
    expect(codigo(cambio)).toBe('ok');
    const leido = await consultar.ejecutar(hotel.centro);
    expect(leido.base.find((p) => p.tipoId === uno)?.precio.aTexto()).toBe('1000.00');
    expect(leido.base.find((p) => p.tipoId === dos)?.precio.aTexto()).toBe('100000000.00');
    expect(leido.temporadas).toMatchObject([{ desde: '2026-12-15', hasta: '2027-01-10' }]);
    expect(leido.temporadas[0]?.precios.map((p) => [p.tipoId, p.precio.aTexto()])).toEqual([
      [dos, '250000.00'],
    ]);
    expect((await consultar.ejecutar(hotel.playa)).temporadas).toEqual([]);
    expect(codigo(await temporadas.eliminar(hotel.playa, t.temporadaId))).toBe(
      'temporada.no_encontrada',
    );
    expect(codigo(await temporadas.eliminar(hotel.centro, t.temporadaId))).toBe('ok');
  });

  it('un tipo de otra sede o que no existe se rechaza sin decir cuál de las dos', async () => {
    const ajeno = await crearTipo(hotel.playa);
    for (const tipoId of [ajeno, randomUUID()]) {
      const precios = [{ tipoId, precio: '120000' }];
      expect(codigo(await base.ejecutar(hotel.centro, precios))).toBe('tarifa.tipo_invalido');
      const t = pedida(tipoId, '2028-01-01', '2028-01-02');
      expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('tarifa.tipo_invalido');
    }
    expect((await consultar.ejecutar(hotel.centro)).temporadas).toEqual([]);
  });

  it('de varias temporadas cruzadas a la vez entra una sola', async () => {
    const tipoId = await crearTipo();
    const r = await Promise.all(
      Array.from({ length: 10 }, () =>
        temporadas.crear(hotel.centro, pedida(tipoId, '2029-01-01', '2029-01-05')),
      ),
    );
    expect(r.map(codigo).sort()).toEqual(['ok', ...Array<string>(9).fill('temporada.cruzada')]);
  });

  it('la base respalda las reglas aunque el dominio no mire', async () => {
    const insertar = (desde: string, hasta: string) =>
      s.admin.pool.query(
        `INSERT INTO temporadas SELECT empresa_id, sede_id, gen_random_uuid(), 'Directa', $2, $3
           FROM temporadas WHERE empresa_id = $1 LIMIT 1`,
        [hotel.empresaId, desde, hasta],
      );
    await expect(insertar('2029-01-05', '2029-01-09')).rejects.toMatchObject({
      constraint: 'temporadas_sin_cruces',
    });
    for (const [desde, hasta] of [
      ['2030-01-02', '2030-01-01'],
      ['2030-01-01', '2031-01-02'],
      ['2030-01-01', 'infinity'],
    ] as const) {
      await expect(insertar(desde, hasta)).rejects.toMatchObject({
        constraint: 'temporadas_fechas',
      });
    }
    for (const tabla of ['tarifas_base', 'precios_temporada']) {
      for (const malo of ['999', '180000.50', '100000001', 'NaN']) {
        await expect(
          s.admin.pool.query(`UPDATE ${tabla} SET precio = $2 WHERE empresa_id = $1`, [
            hotel.empresaId,
            malo,
          ]),
        ).rejects.toMatchObject({ constraint: `${tabla}_precio` });
      }
    }
  });

  it('eliminar un tipo se lleva sus precios y deja la temporada, que se puede renombrar', async () => {
    const tipoId = await crearTipo();
    const t = pedida(tipoId, '2031-01-01', '2031-01-05');
    await base.ejecutar(hotel.centro, [{ tipoId, precio: '120000' }]);
    await temporadas.crear(hotel.centro, t);
    expect(codigo(await tipos.eliminar(hotel.centro, tipoId))).toBe('ok');
    const { base: queda, temporadas: todas } = await consultar.ejecutar(hotel.centro);
    expect(queda.some((p) => p.tipoId === tipoId)).toBe(false);
    expect(todas.find((x) => x.temporadaId === t.temporadaId)?.precios).toEqual([]);
    const r = await temporadas.editar(hotel.centro, t.temporadaId, { nombre: 'Reyes' });
    expect(codigo(r)).toBe('ok');
  });

  it('eliminar tipos mientras se les pone precio no traba ni falla raro', async () => {
    for (let i = 0; i < 10; i++) {
      const tipoId = await crearTipo();
      const noche = `2032-01-${String(i + 1).padStart(2, '0')}`;
      const t = pedida(tipoId, noche, noche);
      expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('ok');
      const precios = [{ tipoId, precio: '120000' }];
      const [borrado, ...puestos] = await Promise.all([
        tipos.eliminar(hotel.centro, tipoId),
        base.ejecutar(hotel.centro, precios),
        temporadas.editar(hotel.centro, t.temporadaId, { precios }),
      ]);
      expect(codigo(borrado)).toBe('ok');
      for (const puesto of puestos)
        expect(['ok', 'tarifa.tipo_invalido']).toContain(codigo(puesto));
    }
  });
});
