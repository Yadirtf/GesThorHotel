import { randomBytes } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { componerSesiones } from '../../src/modulos/identidad/infraestructura/componer-sesiones';
import { RED, apoyoSegundoFactor, codigoDe } from './apoyo-segundo-factor';
import { armarSesionesPg, codigo, solicitudPara } from './apoyo-sesiones';

/** Verificación en dos pasos (#62) con las funciones de 0012 y los roles de producción. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const f = apoyoSegundoFactor(s);

const consulta = async <T extends Record<string, unknown>>(sql: string, valores: unknown[]) =>
  (await s.admin.pool.query<T>(sql, valores)).rows;

describe('inscripción', () => {
  it('la dueña no entra con contraseña sola: conecta la app y su secreto queda cifrado', async () => {
    const d = await f.duenaInscrita();
    expect(d.activado.codigosRecuperacion).toHaveLength(10);
    const [fila] = await consulta<{ largo: number; codigos: number; desafios: number }>(
      `SELECT length(secreto_cifrado) AS largo,
              (SELECT count(*)::int FROM plataforma.codigos_recuperacion WHERE cuenta_id = $1) AS codigos,
              (SELECT count(*)::int FROM plataforma.desafios_acceso WHERE cuenta_id = $1 AND usado_en IS NULL) AS desafios
         FROM plataforma.segundos_factores WHERE cuenta_id = $1`,
      [d.cuentaId],
    );
    expect(fila).toEqual({ largo: 48, codigos: 10, desafios: 0 });
    const secretoEnBase = await consulta<{ hex: string }>(
      `SELECT encode(secreto_cifrado, 'hex') AS hex FROM plataforma.segundos_factores WHERE cuenta_id = $1`,
      [d.cuentaId],
    );
    expect(secretoEnBase[0]?.hex).not.toContain(d.secreto.toString('hex'));
    const reclamos = await s.firmador?.verificar(d.activado.acceso.token);
    expect(reclamos).toMatchObject({ cuentaId: d.cuentaId, metodo: 'otp' });
  });

  it('al activar cierra las demás sesiones de la cuenta y deja el evento', async () => {
    const d = await f.duenaInscrita();
    const eventos = await consulta<{ tipo: string; usuario_id: string }>(
      `SELECT tipo, usuario_id FROM plataforma.outbox WHERE empresa_id = $1 AND tipo LIKE 'identidad.%'`,
      [d.empresaId],
    );
    expect(eventos.map((e) => e.tipo).sort()).toEqual([
      'identidad.segundo-factor-activado',
      'identidad.sesion-abierta',
    ]);
    expect(eventos.every((e) => e.usuario_id === d.cuentaId)).toBe(true);
    const otra = await f.desafio(d.correo);
    const r = await s.verificar.ejecutar({
      desafio: otra,
      codigo: { tipo: 'app', codigo: codigoDe(d.secreto) },
      ...RED,
    });
    expect(codigo(r)).toBe('ok');
    expect(await s.autenticar.ejecutar(d.activado.acceso.token)).not.toBeNull();
  });

  it('un código equivocado no activa, y la cuenta sigue sin app', async () => {
    const hotel = await s.registrarCuenta();
    const r = await f.entrarConContrasena(hotel.correo);
    if (r.tipo !== 'inscribir-segundo-factor') throw new Error(r.tipo);
    const mal = await s.activar.ejecutar({ desafio: r.desafio, codigo: '000000', ...RED });
    expect(codigo(mal)).toBe('sesion.codigo_invalido');
    const filas = await consulta(
      `SELECT 1 FROM plataforma.segundos_factores WHERE cuenta_id = $1`,
      [hotel.cuentaId],
    );
    expect(filas).toHaveLength(0);
  });
});

describe('entrar con código', () => {
  it('el código abre sesión, no se reutiliza, y el desafío es de un solo uso', async () => {
    const d = await f.duenaInscrita();
    const desafio = await f.desafio(d.correo);
    const dar = (texto: string, de = desafio) =>
      s.verificar.ejecutar({ desafio: de, codigo: { tipo: 'app', codigo: texto }, ...RED });
    expect(codigo(await dar(codigoDe(d.secreto, -1)))).toBe('sesion.codigo_invalido');
    expect(codigo(await dar(codigoDe(d.secreto)))).toBe('ok');
    expect(codigo(await dar(codigoDe(d.secreto)))).toBe('sesion.desafio_invalido');
    expect(codigo(await dar(codigoDe(d.secreto), await f.desafio(d.correo)))).toBe(
      'sesion.codigo_invalido',
    );
  });

  it('cinco códigos fallados frenan la cuenta aunque cambie de desafío', async () => {
    const d = await f.duenaInscrita();
    const mal = async () =>
      s.verificar.ejecutar({
        desafio: await f.desafio(d.correo),
        codigo: { tipo: 'app', codigo: '000000' },
        ...RED,
      });
    for (let i = 0; i < 4; i++) expect(codigo(await mal())).toBe('sesion.codigo_invalido');
    expect(codigo(await mal())).toBe('sesion.bloqueada');
    const bueno = await s.verificar.ejecutar({
      desafio: await f.desafio(d.correo),
      codigo: { tipo: 'app', codigo: codigoDe(d.secreto) },
      ...RED,
    });
    expect(codigo(bueno)).toBe('sesion.bloqueada');
  });

  it('un código de recuperación sirve una vez, queda el evento y quedan 9', async () => {
    const d = await f.duenaInscrita();
    const [primero] = d.activado.codigosRecuperacion;
    const usar = async () =>
      s.verificar.ejecutar({
        desafio: await f.desafio(d.correo),
        codigo: { tipo: 'recuperacion', codigo: primero! },
        ...RED,
      });
    const r = await usar();
    expect(r.ok && r.valor.codigosRestantes).toBe(9);
    expect(codigo(await usar())).toBe('sesion.codigo_invalido');
    const eventos = await consulta<{ carga: { restantes: number } }>(
      `SELECT carga FROM plataforma.outbox WHERE empresa_id = $1 AND tipo = 'identidad.codigo-recuperacion-usado'`,
      [d.empresaId],
    );
    expect(eventos.map((e) => e.carga.restantes)).toEqual([9]);
  });
});

describe('quién debe dar el código y quién puede pedirlo', () => {
  it('a quien nombran administrador, su sesión de contraseña ya no se renueva y al entrar debe inscribirse', async () => {
    const p = await s.registrarPersonal();
    const sesion = await s.entrar(solicitudPara(p.correo));
    await s.admin.pool.query(
      `INSERT INTO public.roles_sede (empresa_id, miembro_id, sede_id, rol)
       SELECT m.empresa_id, m.id, (SELECT id FROM public.sedes WHERE empresa_id = m.empresa_id LIMIT 1),
              'administrador'
         FROM public.miembros m WHERE m.cuenta_id = $1`,
      [p.cuentaId],
    );
    expect(codigo(await s.renovar.ejecutar(sesion.refresh))).toBe('sesion.invalida');
    expect((await f.entrarConContrasena(p.correo)).tipo).toBe('inscribir-segundo-factor');
  });

  it('gesthor_app no crea desafíos ni comprueba códigos: solo la conexión de sesiones', async () => {
    const llamadas = [
      `SELECT * FROM plataforma.crear_desafio(gen_random_uuid(), NULL, $1, NULL, NULL)`,
      `SELECT * FROM plataforma.contar_intento_desafio($1, 'verificar')`,
      `SELECT plataforma.registrar_fallo_codigo($1)`,
      `SELECT * FROM plataforma.exige_segundo_factor(gen_random_uuid(), gen_random_uuid()) WHERE $1::bytea IS NOT NULL`,
      `SELECT * FROM plataforma.abrir_sesion_otp(gen_random_uuid(), gen_random_uuid(), $1, '', '')`,
    ];
    for (const llamada of llamadas) {
      await expect(s.app.pool.query(llamada, [randomBytes(32)])).rejects.toMatchObject({
        code: '42501',
      });
    }
    await expect(
      s.conexionSesion.pool.query(
        `SELECT * FROM plataforma.abrir_sesion_otp(gen_random_uuid(), gen_random_uuid(), $1, '', '')`,
        [randomBytes(32)],
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('crear un desafío exige el usuario del contexto, como abrir sesión', async () => {
    const d = await s.registrarCuenta();
    await expect(
      s.conexionSesion.pool.query(
        `SELECT * FROM plataforma.crear_desafio($1, NULL, $2, NULL, NULL)`,
        [d.cuentaId, randomBytes(32)],
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('la purga borra los desafíos vencidos y deja los vigentes', async () => {
    const hotel = await s.registrarCuenta();
    await f.entrarConContrasena(hotel.correo);
    await f.entrarConContrasena(hotel.correo);
    await s.admin.pool.query(
      `UPDATE plataforma.desafios_acceso SET creado_en = now() - interval '1 hour',
              vence_en = now() - interval '50 minutes'
        WHERE hash = (SELECT hash FROM plataforma.desafios_acceso WHERE cuenta_id = $1 LIMIT 1)`,
      [hotel.cuentaId],
    );
    expect(await componerSesiones.purga(s.ejecutores)?.desafios(1000)).toBeGreaterThanOrEqual(1);
    const quedan = await consulta(`SELECT 1 FROM plataforma.desafios_acceso WHERE cuenta_id = $1`, [
      hotel.cuentaId,
    ]);
    expect(quedan).toHaveLength(1);
  });
});
