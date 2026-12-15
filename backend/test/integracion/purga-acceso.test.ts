import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PurgarAcceso } from '../../src/modulos/identidad/aplicacion/purgar-acceso';
import { componerSesiones } from '../../src/modulos/identidad/infraestructura/componer-sesiones';
import { armarSesionesPg, solicitudPara } from './apoyo-sesiones';

/** Purga de frenos, topes y sesiones (#153) contra PostgreSQL real, con los roles de producción. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);

const purga = componerSesiones.purga(s.ejecutores);
if (!purga) throw new Error('Sin conexión de gesthor_sesion');
const purgar = (lote = 1000) => new PurgarAcceso(purga, { ahora: () => new Date() }, lote);

const cuenta = (tabla: string, donde: string, valores: unknown[]) =>
  s.admin.pool
    .query<{ n: string }>(`SELECT count(*) AS n FROM plataforma.${tabla} WHERE ${donde}`, valores)
    .then(({ rows }) => Number(rows[0]?.n));

const freno = async (ultimoFallo: string, bloqueadoHasta: string | null) => {
  const clave = randomBytes(32);
  await s.admin.pool.query(
    `INSERT INTO plataforma.frenos_acceso (clave, fallos, ultimo_fallo, bloqueado_hasta)
     VALUES ($1, 5, now() - $2::interval, now() + $3::interval)`,
    [clave, ultimoFallo, bloqueadoHasta],
  );
  return clave;
};

let correo = '';
beforeAll(async () => {
  ({ correo } = await s.registrarCuenta());
});

describe('purga de frenos y topes', () => {
  it('borra los frenos olvidados y deja los bloqueos vigentes y los fallos recientes', async () => {
    const olvidado = await freno('20 minutes', null);
    const bloqueoViejo = await freno('40 minutes', '-20 minutes');
    const reciente = await freno('5 minutes', null);
    const bloqueado = await freno('30 minutes', '10 minutes');
    // Terminó hace 10 minutos: todavía no cumple los 15 de olvido desde el fin del bloqueo.
    const recienDesbloqueado = await freno('25 minutes', '-10 minutes');
    await purgar().ejecutar();
    const quedan = (clave: Buffer) => cuenta('frenos_acceso', 'clave = $1', [clave]);
    expect(await quedan(olvidado)).toBe(0);
    expect(await quedan(bloqueoViejo)).toBe(0);
    expect(await quedan(reciente)).toBe(1);
    expect(await quedan(bloqueado)).toBe(1);
    expect(await quedan(recienDesbloqueado)).toBe(1);
  });

  it('borra los topes por correo sin intentos en la última hora', async () => {
    const viejo = randomBytes(32);
    const nuevo = randomBytes(32);
    await s.admin.pool.query(
      `INSERT INTO plataforma.topes_correo (clave, intentos, ultimo_intento)
       VALUES ($1, 30, now() - interval '61 minutes'), ($2, 30, now() - interval '50 minutes')`,
      [viejo, nuevo],
    );
    await purgar().ejecutar();
    expect(await cuenta('topes_correo', 'clave = $1', [viejo])).toBe(0);
    expect(await cuenta('topes_correo', 'clave = $1', [nuevo])).toBe(1);
  });

  it('va por lotes: devuelve cuántas borró para que el bucle siga si llenó uno', async () => {
    for (let i = 0; i < 3; i++) await freno('2 hours', null);
    expect(await purgar(2).ejecutar()).toBe(2);
    expect(await purgar(2).ejecutar()).toBeGreaterThanOrEqual(1);
    expect(await purgar(2).ejecutar()).toBe(0);
  });
});

describe('purga de sesiones', () => {
  const abrir = async () => {
    const r = await s.iniciar.ejecutar(solicitudPara(correo));
    if (!r.ok) throw new Error(r.error.codigo);
    const rotada = await s.renovar.ejecutar(r.valor.refresh);
    if (!rotada.ok) throw new Error(rotada.error.codigo);
    const { rows } = await s.admin.pool.query<{ id: string }>(
      `SELECT id FROM plataforma.sesiones ORDER BY creada_en DESC LIMIT 1`,
    );
    return rows[0]?.id ?? '';
  };
  const envejecer = (id: string, cambios: string) =>
    s.admin.pool.query(`UPDATE plataforma.sesiones SET ${cambios} WHERE id = $1`, [id]);
  const queda = (id: string) => cuenta('sesiones', 'id = $1', [id]);
  const usados = (id: string) => cuenta('refresh_usados', 'sesion_id = $1', [id]);

  it('borra las vencidas o revocadas hace más de 30 días, con sus refresh usados', async () => {
    const revocada = await abrir();
    await envejecer(
      revocada,
      `revocada_en = now() - interval '31 days', motivo_revocacion = 'cierre'`,
    );
    const sinUso = await abrir();
    await envejecer(sinUso, `usada_en = now() - interval '31 days'`);
    const vencida = await abrir();
    await envejecer(vencida, `vence_en = now() - interval '31 days'`);
    expect(await usados(revocada)).toBe(1);
    await purgar().ejecutar();
    for (const id of [revocada, sinUso, vencida]) {
      expect(await queda(id)).toBe(0);
      expect(await usados(id)).toBe(0);
    }
  });

  it('deja las vivas y las que vencieron o se revocaron hace menos de 30 días', async () => {
    const viva = await abrir();
    const revocadaReciente = await abrir();
    await envejecer(
      revocadaReciente,
      `revocada_en = now() - interval '29 days', motivo_revocacion = 'reuso'`,
    );
    const vencidaReciente = await abrir();
    await envejecer(vencidaReciente, `usada_en = now() - interval '20 days'`);
    await purgar().ejecutar();
    for (const id of [viva, revocadaReciente, vencidaReciente]) expect(await queda(id)).toBe(1);
    expect(await usados(viva)).toBe(1);
  });
});

describe('quién puede purgar', () => {
  const rechaza = (consulta: string) =>
    expect(s.app.pool.query(consulta)).rejects.toMatchObject({ code: '42501' });

  it('gesthor_app no purga sesiones ni toca frenos ni topes', async () => {
    await rechaza('SELECT plataforma.purgar_sesiones(10)');
    await rechaza('DELETE FROM plataforma.frenos_acceso');
    await rechaza('DELETE FROM plataforma.topes_correo');
    await rechaza('SELECT 1 FROM plataforma.topes_correo');
  });

  it('gesthor_sesion purga sesiones solo por la función, nunca borrándolas directo', async () => {
    await expect(
      s.conexionSesion.pool.query('DELETE FROM plataforma.sesiones'),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      s.conexionSesion.pool.query('DELETE FROM plataforma.refresh_usados'),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      s.conexionSesion.pool.query('SELECT plataforma.purgar_sesiones(0)'),
    ).rejects.toMatchObject({ code: '22023' });
  });
});
