import { randomInt, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { CambiarCompania } from '../../src/modulos/companias/aplicacion/cambiar-compania';
import { ConsultarCompanias } from '../../src/modulos/companias/aplicacion/consultar-companias';
import { RegistrarCompania } from '../../src/modulos/companias/aplicacion/registrar-compania';
import {
  NombresCompaniasPg,
  RepositorioCompaniasPg,
} from '../../src/modulos/companias/infraestructura/repositorio-companias-pg';
import { codigo, s } from './apoyo-habitaciones';
import { ejecutor, hotel } from './apoyo-reservas';

/** Las compañías (#92) sobre la base real: gesthor_app con RLS, el NIT único y los cambios de uno en uno. */
const reloj = { ahora: () => new Date() };
const repositorio = new RepositorioCompaniasPg(ejecutor);
const registrar = new RegistrarCompania(repositorio, reloj);
const cambiar = new CambiarCompania(repositorio, reloj);
const consultar = new ConsultarCompanias(repositorio);
const nit = () => String(randomInt(100_000_000, 999_999_999));
const pedida = (cambios: object = {}) => ({
  companiaId: randomUUID() as string,
  nit: nit(),
  razonSocial: 'Agencia Ñandú & Cía',
  correo: 'pagos@agencia.com',
  telefono: null,
  credito: { plazoDias: 30, cupo: '5000000' },
  ...cambios,
});
const crear = async (p = pedida(), en: Solicitante = hotel.centro) =>
  codigo(await registrar.ejecutar(en, p, true));
const nombres = async (texto: string, en: Solicitante = hotel.centro) =>
  (await consultar.buscar(en, { texto, archivadas: false })).companias.map((c) => c.razonSocial);

describe('compañías en PostgreSQL (#92)', () => {
  let otroHotel: Solicitante;
  beforeAll(async () => {
    const empresaId = randomUUID();
    await s.admin.pool.query(
      `INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
       VALUES ($1, $1, $2, '1', 'Otro hotel')`,
      [empresaId, nit()],
    );
    otroHotel = { ...hotel.centro, empresaId };
  });

  it('guarda y lee el crédito exacto', async () => {
    const p = pedida();
    expect(await crear(p)).toBe('ok');
    const leida = await consultar.una(hotel.centro, p.companiaId);
    expect(JSON.parse(JSON.stringify(leida))).toMatchObject({
      valor: { credito: { plazoDias: 30, cupo: '5000000.00' }, archivada: false, version: 1 },
    });
  });

  it('busca sin tildes, por el comienzo de cada palabra o del NIT', async () => {
    const marca = `Zeta${randomInt(1e6)}`;
    const p = pedida({ razonSocial: `Turismo Amazónico ${marca}` });
    await crear(p);
    for (const texto of [
      `amazonico ${marca}`,
      `${marca.toUpperCase()} turis`,
      p.nit,
      `${p.nit}-`,
    ]) {
      expect(await nombres(texto), texto).toContain(p.razonSocial);
    }
    expect(await nombres(`mazonico ${marca}`)).toEqual([]);
  });

  it('un número también puede ser el comienzo del nombre', async () => {
    const numero = String(randomInt(10_000, 99_999));
    const p = pedida({ nit: `8${nit().slice(1)}`, razonSocial: `${numero} Horas Travel` });
    await crear(p);
    expect(await nombres(numero)).toContain(p.razonSocial);
  });

  it('dos a la vez con el mismo NIT: queda una; la misma repetida vale las dos veces', async () => {
    const mismo = nit();
    const choque = await Promise.all([
      crear(pedida({ nit: mismo })),
      crear(pedida({ nit: mismo })),
    ]);
    expect(choque.sort()).toEqual(['compania.nit_en_uso', 'ok']);
    const p = pedida();
    expect(await Promise.all([crear(p), crear(p)])).toEqual(['ok', 'ok']);
  });

  it('dos cambios a la vez con la misma versión: el segundo debe revisar', async () => {
    const p = pedida();
    await crear(p);
    const editar = async (telefono: string) =>
      codigo(await cambiar.editar(hotel.centro, p.companiaId, { version: 1, telefono }, true));
    const r = await Promise.all([editar('3001234567'), editar('3007654321')]);
    expect(r.sort()).toEqual(['compania.version_vieja', 'ok']);
  });

  it('otro hotel no la ve, no la cambia, y puede registrar el mismo NIT', async () => {
    const p = pedida();
    await crear(p);
    expect(await consultar.una(otroHotel, p.companiaId)).toMatchObject({ ok: false });
    expect(codigo(await cambiar.archivar(otroHotel, p.companiaId, true))).toBe(
      'compania.no_encontrada',
    );
    expect(await nombres(p.nit, otroHotel)).toEqual([]);
    expect(await crear(pedida({ nit: p.nit }), otroHotel)).toBe('ok');
    const nombrar = new NombresCompaniasPg(ejecutor);
    expect((await nombrar.leer(contextoDe(otroHotel), [p.companiaId])).size).toBe(0);
    expect((await nombrar.leer(contextoDe(hotel.centro), [p.companiaId])).get(p.companiaId)).toBe(
      p.razonSocial,
    );
  });

  it('la aplicación no puede corregir el NIT ni borrar', async () => {
    const { rows } = await s.admin.pool.query<{ nit: boolean; borrar: boolean }>(
      `SELECT has_column_privilege('gesthor_app', 'companias', 'nit', 'UPDATE') AS nit,
              has_table_privilege('gesthor_app', 'companias', 'DELETE') AS borrar`,
    );
    expect(rows).toEqual([{ nit: false, borrar: false }]);
  });
});
