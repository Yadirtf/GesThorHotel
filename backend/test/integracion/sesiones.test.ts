import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { armarSesionesPg, CONTRASENA, codigo, solicitudPara } from './apoyo-sesiones';
import { sembrarMiembro } from './rls/semillas';

/** Inicio, renovación y cierre de sesión reales (#59) con las funciones de 0005. */
const s = armarSesionesPg();
const { admin, repos, firmador, iniciar, renovar, cerrar, autenticar } = s;
afterAll(s.cerrarConexiones);

let correo = '';
let empresaId = '';
let cuentaId = '';
beforeAll(async () => {
  ({ correo, empresaId, cuentaId } = await s.registrarPersonal());
});

const solicitud = (cambios: Parameters<typeof solicitudPara>[1] = {}) =>
  solicitudPara(correo, cambios);
const entrar = () => s.entrar(solicitud());
const sesionDe = async (token: string) => (await firmador?.verificar(token))?.sesionId ?? '';
const comoAdmin = (consulta: string, sid: string) =>
  admin.pool.query<Record<string, string>>(consulta, [sid]);

describe('sesiones en PostgreSQL', () => {
  it('entra con la contraseña real, guarda solo el hash del refresh y el perfil se lee', async () => {
    const inicio = await entrar();
    const reclamos = await autenticar.ejecutar(inicio.acceso.token);
    expect(reclamos).toMatchObject({ cuentaId, empresaId, metodo: 'pwd' });
    const { rows } = await comoAdmin(
      `SELECT encode(hash_refresh, 'hex') AS h FROM plataforma.sesiones WHERE id = $1`,
      reclamos?.sesionId ?? '',
    );
    expect(rows[0]?.h).toHaveLength(64);
    expect(rows[0]?.h).not.toContain(Buffer.from(inicio.refresh).toString('hex'));
    expect(await repos.perfil.leer(reclamos!)).toEqual({
      nombre: 'Persona de prueba',
      correo,
      empresaId,
    });
  });

  it('contraseña mala o correo ajeno: mismo error, y el freno queda guardado por clave hasheada', async () => {
    const ip = '198.51.100.77';
    const mala = await iniciar.ejecutar(solicitud({ contrasena: 'otra frase larga', ip }));
    const nadie = await iniciar.ejecutar(solicitud({ identificador: 'nadie@gesthor.test', ip }));
    expect([codigo(mala), codigo(nadie)]).toEqual(Array(2).fill('sesion.credenciales_invalidas'));
    const estado = await repos.frenos.leer(correo, ip);
    expect(estado?.fallos).toBe(1);
    expect(codigo(await iniciar.ejecutar(solicitud({ ip })))).toBe('ok');
    expect(await repos.frenos.leer(correo, ip)).toBeNull();
  });

  it('rota, da gracia de 30 s al refresh viejo y su reuso, con el nuevo ya en uso, revoca la sesión', async () => {
    const inicio = await entrar();
    const sid = await sesionDe(inicio.acceso.token);
    const r = await renovar.ejecutar(inicio.refresh);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(await autenticar.ejecutar(r.valor.acceso.token)).not.toBeNull();
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('sesion.reintentar');
    await comoAdmin(
      `UPDATE plataforma.refresh_usados SET usado_en = usado_en - interval '1 minute' WHERE sesion_id = $1`,
      sid,
    );
    await comoAdmin(
      `UPDATE plataforma.sesiones SET usada_en = usada_en - interval '1 minute' WHERE id = $1`,
      sid,
    );
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('sesion.invalida');
    expect(codigo(await renovar.ejecutar(r.valor.refresh))).toBe('sesion.invalida');
    expect(await autenticar.ejecutar(r.valor.acceso.token)).toBeNull();
    const { rows } = await comoAdmin(
      'SELECT motivo_revocacion FROM plataforma.sesiones WHERE id = $1',
      sid,
    );
    expect(rows[0]?.motivo_revocacion).toBe('reuso');
  });

  it('vence tras 12 h sin uso aunque el refresh sea el vigente', async () => {
    const inicio = await entrar();
    await comoAdmin(
      `UPDATE plataforma.sesiones SET usada_en = now() - interval '13 hours' WHERE id = $1`,
      await sesionDe(inicio.acceso.token),
    );
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('sesion.invalida');
  });

  it('cerrar revoca al instante, también con el refresh recién rotado por otra pestaña', async () => {
    const inicio = await entrar();
    const r = await renovar.ejecutar(inicio.refresh);
    await cerrar.ejecutar(inicio.refresh);
    expect(await autenticar.ejecutar(inicio.acceso.token)).toBeNull();
    expect(codigo(await renovar.ejecutar(r.ok ? r.valor.refresh : ''))).toBe('sesion.invalida');
  });

  it('el último dueño activo no se puede dar de baja', async () => {
    const dueno = await s.registrarCuenta();
    await expect(
      admin.pool.query(`UPDATE miembros SET estado = 'inactivo' WHERE cuenta_id = $1`, [
        dueno.cuentaId,
      ]),
    ).rejects.toMatchObject({ code: 'GT002' });
  });

  it('dar de baja cierra sus sesiones: ni entra ni revive su refresh al reactivarlo', async () => {
    const correoEmpleada = `rosa-${randomUUID()}@gesthor.test`;
    const empleada = await sembrarMiembro(empresaId, {
      correo: correoEmpleada,
      hash: await s.hasheador.hashear(CONTRASENA),
    });
    const inicio = { valor: await s.entrar(solicitudPara(correoEmpleada)) };
    const estado = (valor: string) =>
      admin.pool.query(`UPDATE miembros SET estado = $1 WHERE cuenta_id = $2`, [valor, empleada]);
    await estado('inactivo');
    expect(await autenticar.ejecutar(inicio.valor.acceso.token)).toBeNull();
    expect(codigo(await iniciar.ejecutar(solicitudPara(correoEmpleada)))).toBe('sesion.sin_acceso');
    const { rows } = await admin.pool.query<{ motivo: string }>(
      `SELECT motivo_revocacion AS motivo FROM plataforma.sesiones WHERE cuenta_id = $1`,
      [empleada],
    );
    expect(rows.map((r) => r.motivo)).toEqual(['baja']);
    await estado('activo');
    expect(await autenticar.ejecutar(inicio.valor.acceso.token)).toBeNull();
    expect(codigo(await renovar.ejecutar(inicio.valor.refresh))).toBe('sesion.invalida');
    expect(codigo(await iniciar.ejecutar(solicitudPara(correoEmpleada)))).toBe('ok');
  });
});
