import { randomBytes } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { RED, apoyoSegundoFactor, bytesDe, codigoDe } from './apoyo-segundo-factor';
import { armarSesionesPg, codigo } from './apoyo-sesiones';

/** Carreras y defensas de la base en la verificación en dos pasos (#62), con peticiones a la vez. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const f = apoyoSegundoFactor(s);

const fallosDe = async (cuentaId: string) =>
  (
    await s.admin.pool.query<{ fallos: number; cerrado: boolean }>(
      `SELECT fallos, bloqueado_hasta > now() AS cerrado FROM plataforma.segundos_factores WHERE cuenta_id = $1`,
      [cuentaId],
    )
  ).rows[0];

describe('ráfagas y carreras', () => {
  it('diez códigos a la vez: solo cinco llegan a comprobarse y el freno queda cerrado', async () => {
    const d = await f.duenaInscrita();
    const desafio = await f.desafio(d.correo);
    const intentos = Array.from({ length: 10 }, () =>
      s.verificar.ejecutar({ desafio, codigo: { tipo: 'app', codigo: '000000' }, ...RED }),
    );
    const codigos = (await Promise.all(intentos)).map(codigo);
    expect(codigos.filter((c) => c !== 'sesion.desafio_invalido')).toHaveLength(5);
    expect(await fallosDe(d.cuentaId)).toEqual({ fallos: 5, cerrado: true });
  });

  it('un desafío nuevo gasta el anterior: no se juntan desafíos para repartir intentos', async () => {
    const d = await f.duenaInscrita();
    const viejo = await f.desafio(d.correo);
    await f.desafio(d.correo);
    const r = await s.verificar.ejecutar({
      desafio: viejo,
      codigo: { tipo: 'app', codigo: codigoDe(d.secreto) },
      ...RED,
    });
    expect(codigo(r)).toBe('sesion.desafio_invalido');
  });

  it('el mismo código en dos peticiones a la vez abre una sola sesión', async () => {
    const d = await f.duenaInscrita();
    const desafio = await f.desafio(d.correo);
    const bueno = { tipo: 'app' as const, codigo: codigoDe(d.secreto) };
    const r = await Promise.all([
      s.verificar.ejecutar({ desafio, codigo: bueno, ...RED }),
      s.verificar.ejecutar({ desafio, codigo: bueno, ...RED }),
    ]);
    expect(r.map(codigo).filter((c) => c === 'ok')).toHaveLength(1);
  });

  it('activar dos veces a la vez con el mismo desafío deja una sola app', async () => {
    const hotel = await s.registrarCuenta();
    const r = await f.entrarConContrasena(hotel.correo);
    if (r.tipo !== 'inscribir-segundo-factor') throw new Error(r.tipo);
    const actual = codigoDe(bytesDe(r.secreto));
    const activaciones = await Promise.all([
      s.activar.ejecutar({ desafio: r.desafio, codigo: actual, ...RED }),
      s.activar.ejecutar({ desafio: r.desafio, codigo: actual, ...RED }),
    ]);
    expect(activaciones.filter((a) => a.ok)).toHaveLength(1);
    const { rows } = await s.admin.pool.query<{ codigos: number }>(
      `SELECT count(*)::int AS codigos FROM plataforma.codigos_recuperacion WHERE cuenta_id = $1`,
      [hotel.cuentaId],
    );
    expect(rows[0]?.codigos).toBe(10);
  });
});

describe('la base no abre sesiones con código sin desafío', () => {
  it("abrir_sesion solo abre sesiones de contraseña: 'otp' se rechaza aunque el contexto sea suyo", async () => {
    const d = await f.duenaInscrita();
    const cliente = await s.conexionSesion.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query(`SELECT set_config('app.usuario_id', $1, true)`, [d.cuentaId]);
      await expect(
        cliente.query(`SELECT * FROM plataforma.abrir_sesion($1, NULL, $2, 'otp', '', '')`, [
          d.cuentaId,
          randomBytes(32),
        ]),
      ).rejects.toMatchObject({ code: '22023' });
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
  });
});
