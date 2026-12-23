import { CATALOGO_VIGENTE, faltaParaPublicar, leerOferta } from '@gesthor/catalogo';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OperadoresPg } from '../../src/modulos/identidad/infraestructura/operadores-pg';
import { EditarOferta } from '../../src/modulos/oferta/aplicacion/editar-oferta';
import { OfertasPg } from '../../src/modulos/oferta/infraestructura/ofertas-pg';
import { ESENCIAL } from '../unitarias/oferta-en-memoria';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';
import { armarSesionesPg } from './apoyo-sesiones';

/** La oferta de planes (#219, ADR-0020) sobre PostgreSQL, con los roles de producción. */
const s = armarSesionesPg();
const { duenaInscrita } = apoyoSegundoFactor(s);
const operadores = new OperadoresPg(s.ejecutores.app);
const ofertas = new OfertasPg(s.ejecutores.app);
const editar = new EditarOferta(ofertas, CATALOGO_VIGENTE);
const nombrar = (cuentaId: string) =>
  s.admin.pool.query('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [cuentaId]);
type Sesion = { cuentaId: string; empresaId: string; sesionId: string };

async function duena(): Promise<Sesion> {
  const { activado } = await duenaInscrita();
  const sesion = await s.autenticar.ejecutar(activado.acceso.token);
  if (!sesion) throw new Error('Sin sesión');
  return sesion;
}
let operadora: Sesion;
let ajena: Sesion;
/** La última publicada al empezar: otras pruebas pudieron publicar en esta base. */
let previa: number;

beforeAll(async () => {
  [operadora, ajena] = await Promise.all([duena(), duena()]);
  await nombrar(operadora.cuentaId);
  previa = (await ofertas.vigente())?.numero ?? 0;
});
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores');
  await s.cerrarConexiones();
});

describe('quién es operador', () => {
  it('solo la cuenta nombrada, con su propia sesión de código', async () => {
    expect(await operadores.esOperador(operadora)).toBe(true);
    expect(await operadores.esOperador(ajena)).toBe(false);
    // La sesión de la operadora con el contexto de otra cuenta.
    expect(await operadores.esOperador({ ...ajena, sesionId: operadora.sesionId })).toBe(false);
  });

  it.each([
    ['con contraseña sola', `metodo = 'pwd'`, `metodo = 'otp'`],
    [
      'cerrada',
      `revocada_en = now(), motivo_revocacion = 'cierre'`,
      `revocada_en = NULL, motivo_revocacion = NULL`,
    ],
  ])('una sesión %s no sirve', async (_caso, cambio, vuelta) => {
    const cambiar = (que: string) =>
      s.admin.pool.query(`UPDATE plataforma.sesiones SET ${que} WHERE id = $1`, [
        operadora.sesionId,
      ]);
    await cambiar(cambio);
    expect(await operadores.esOperador(operadora)).toBe(false);
    await cambiar(vuelta);
    expect(await operadores.esOperador(operadora)).toBe(true);
  });

  it('sin segundo factor no se puede nombrar, y al perderlo deja de serlo', async () => {
    const { cuentaId } = await s.registrarPersonal();
    await expect(nombrar(cuentaId)).rejects.toThrow(/operadores_cuenta_id_fkey/);
    const otra = await duena();
    await nombrar(otra.cuentaId);
    await s.admin.pool.query('DELETE FROM plataforma.codigos_recuperacion WHERE cuenta_id = $1', [
      otra.cuentaId,
    ]);
    await s.admin.pool.query('DELETE FROM plataforma.segundos_factores WHERE cuenta_id = $1', [
      otra.cuentaId,
    ]);
    expect(await operadores.esOperador(otra)).toBe(false);
  });
});

const borrador = async () => (await ofertas.paraEditar()).borrador;

describe('editar y publicar', () => {
  it('trae planes recomendados, listos para publicar y sin publicar', async () => {
    const { rows } = await s.admin.pool.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM plataforma.ofertas WHERE numero = 0',
    );
    expect(rows[0]?.n).toBe(1);
    const leida = leerOferta(CATALOGO_VIGENTE, await borrador());
    if (!leida.ok) throw new Error(JSON.stringify(leida.error));
    expect(leida.valor.planes.map((p) => p.nombre)).toEqual([
      'Esencial',
      'Con factura',
      'Vende en línea',
    ]);
    expect(faltaParaPublicar(leida.valor)).toBeNull();
    expect((await ofertas.vigente())?.numero ?? 0).toBe(previa);
  });

  it('guarda entero, publica una vez por revisión y lo publicado no cambia al seguir editando', async () => {
    const { revision } = await borrador();
    const oferta = {
      planes: [ESENCIAL],
      sueltos: [{ modulo: 'facturacion-electronica', precio: '39000' }],
    };
    expect(await editar.guardar(operadora, revision, oferta)).toEqual({
      ok: true,
      valor: revision + 1,
    });
    expect(await borrador()).toEqual({
      revision: revision + 1,
      planes: [ESENCIAL],
      sueltos: [{ modulo: 'facturacion-electronica', precio: '39000.00' }],
    });
    const publicar = () => editar.publicar(operadora, revision + 1);
    expect(await Promise.all([publicar(), publicar(), publicar()])).toEqual(
      Array(3).fill({ ok: true, valor: previa + 1 }),
    );
    const nueva = { ...oferta, planes: [{ ...ESENCIAL, precioHabitacion: '7000' }] };
    await editar.guardar(operadora, revision + 1, nueva);
    const vigente = await ofertas.vigente();
    expect(vigente).toMatchObject({
      numero: previa + 1,
      planes: [{ precioHabitacion: '6000.00' }],
    });
    expect(vigente?.publicadaEn.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(await editar.publicar(operadora, revision + 2)).toEqual({ ok: true, valor: previa + 2 });
    expect(await ofertas.vigente()).toMatchObject({ planes: [{ precioHabitacion: '7000.00' }] });
    expect(await ofertas.paraEditar()).toMatchObject({
      borrador: { revision: revision + 2 },
      publicada: { numero: previa + 2 },
    });
  });

  it('de varios guardados a la vez gana uno', async () => {
    const { revision, ...oferta } = await borrador();
    const r = await Promise.all(
      [1, 2, 3, 4].map(() => editar.guardar(operadora, revision, oferta)),
    );
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect((await borrador()).revision).toBe(revision + 1);
  });

  it('la base vuelve a exigir un operador y rechaza un precio fuera de rango', async () => {
    const { revision } = await borrador();
    const oferta = { planes: [], sueltos: [] };
    for (const intento of [
      ofertas.guardar(ajena, revision, oferta),
      ofertas.publicar(ajena, revision),
      ofertas.guardar({ ...ajena, sesionId: operadora.sesionId }, revision, oferta),
    ]) {
      expect(await intento).toBe('sin-permiso');
    }
    const barato = { planes: [{ ...ESENCIAL, precioHabitacion: '1' }], sueltos: [] };
    await expect(ofertas.guardar(operadora, revision, barato)).rejects.toMatchObject({
      cause: { code: '23514' },
    });
    expect((await borrador()).revision).toBe(revision);
  });

  it.each([
    `UPDATE plataforma.ofertas SET revision = 99 WHERE numero = 1`,
    `UPDATE plataforma.oferta_planes SET precio_habitacion = 1000 WHERE numero = 1`,
    `UPDATE plataforma.oferta_planes SET numero = 1 WHERE numero = 0`,
    `DELETE FROM plataforma.oferta_sueltos WHERE numero > 0`,
    `INSERT INTO plataforma.oferta_sueltos VALUES (1, 'spa', 5000)`,
    `DELETE FROM plataforma.ofertas WHERE numero = 1`,
    `TRUNCATE plataforma.oferta_planes`,
  ])('ni el dueño de las tablas cambia lo publicado: %s', async (orden) => {
    await expect(s.admin.pool.query(orden)).rejects.toThrow(/lo publicado no|cannot truncate/);
    await expect(s.app.pool.query(orden)).rejects.toThrow(/permission denied/);
  });
});
