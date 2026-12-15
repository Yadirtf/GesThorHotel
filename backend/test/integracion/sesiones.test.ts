import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Nit } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { RepositorioRegistroPg } from '../../src/modulos/empresas/infraestructura/repositorio-registro-pg';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { CerrarSesion } from '../../src/modulos/identidad/aplicacion/cerrar-sesion';
import { IniciarSesion } from '../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { RenovarSesion } from '../../src/modulos/identidad/aplicacion/renovar-sesion';
import { componerSesiones } from '../../src/modulos/identidad/infraestructura/componer-sesiones';
import { HasheadorArgon2 } from '../../src/modulos/identidad/infraestructura/hasheador-argon2';
import { SecretosNode } from '../../src/modulos/identidad/infraestructura/secretos-node';
import { conectarBasePrueba } from './base-datos-prueba';
import { conectarComoApp } from './rls/conexion-como-app';

/** Inicio, renovación y cierre de sesión reales (#59) como gesthor_app, con las funciones de 0005. */
const app = conectarComoApp();
const admin = conectarBasePrueba();
afterAll(() => Promise.all([app.pool.end(), admin.pool.end()]));

const ejecutor = crearEjecutorIdentidad(app);
const reloj = { ahora: () => new Date() };
const repos = componerSesiones.repositorios(ejecutor);
const firmador = componerSesiones.firmador([randomBytes(32).toString('hex')], reloj, ejecutor);
const hasheador = new HasheadorArgon2();
const secretos = new SecretosNode();
const iniciar = new IniciarSesion({ ...repos, hasheador, firmador, secretos, reloj });
const renovar = new RenovarSesion(repos.sesiones, firmador, secretos);
const cerrar = new CerrarSesion(repos.sesiones);
const autenticar = new AutenticarAcceso(firmador, repos.sesiones);

const CONTRASENA = 'una frase muy segura';
let correo = '';
let empresaId = '';
let cuentaId = '';

beforeAll(async () => {
  correo = `ana-${randomUUID()}@gesthor.test`;
  const nit = Nit.deTexto(String(randomInt(100_000_000, 999_999_999)));
  if (!nit.ok) throw new Error('NIT');
  const registro = new RepositorioRegistroPg({
    ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
  });
  const r = await registro.guardar(
    {
      nit: nit.valor,
      razonSocial: 'Hotel Sesión SAS',
      nombreSede: 'Centro',
      ciudad: 'Cali',
      habitaciones: 10,
    },
    { correo, nombre: 'Ana Gómez', hash: await hasheador.hashear(CONTRASENA) },
  );
  if (!r.ok) throw new Error(r.error.mensaje);
  ({ empresaId, cuentaId } = r.valor);
});

const solicitud = (cambios: Record<string, unknown> = {}) => ({
  correo,
  contrasena: CONTRASENA,
  empresaId: null,
  ip: `203.0.113.${randomInt(1, 250)}`,
  agente: 'Prueba',
  ...cambios,
});
const entrar = async () => {
  const r = await iniciar.ejecutar(solicitud());
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : (r.error?.codigo ?? '');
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
    expect(await repos.perfil.leer(reclamos!)).toEqual({ nombre: 'Ana Gómez', correo, empresaId });
  });

  it('contraseña mala o correo ajeno: mismo error, y el freno queda guardado por clave hasheada', async () => {
    const ip = '198.51.100.77';
    const mala = await iniciar.ejecutar(solicitud({ contrasena: 'otra frase larga', ip }));
    const nadie = await iniciar.ejecutar(solicitud({ correo: 'nadie@gesthor.test', ip }));
    expect([codigo(mala), codigo(nadie)]).toEqual(Array(2).fill('sesion.credenciales_invalidas'));
    const estado = await repos.frenos.leer(correo, ip);
    expect(estado?.fallos).toBe(1);
    expect(codigo(await iniciar.ejecutar(solicitud({ ip })))).toBe('ok');
    expect(await repos.frenos.leer(correo, ip)).toBeNull();
  });

  it('rota, da gracia de 30 s al refresh viejo y su reuso después revoca la sesión', async () => {
    const inicio = await entrar();
    const sid = await sesionDe(inicio.acceso.token);
    const r = await renovar.ejecutar(inicio.refresh);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('sesion.reintentar');
    await comoAdmin(
      `UPDATE plataforma.refresh_usados SET usado_en = usado_en - interval '1 minute' WHERE sesion_id = $1`,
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

  it('el miembro inactivo pierde las sesiones abiertas y no puede abrir otra', async () => {
    const inicio = await entrar();
    await admin.pool.query(`UPDATE miembros SET estado = 'inactivo' WHERE cuenta_id = $1`, [
      cuentaId,
    ]);
    try {
      expect(await autenticar.ejecutar(inicio.acceso.token)).toBeNull();
      expect(codigo(await iniciar.ejecutar(solicitud()))).toBe('sesion.sin_acceso');
    } finally {
      await admin.pool.query(`UPDATE miembros SET estado = 'activo' WHERE cuenta_id = $1`, [
        cuentaId,
      ]);
    }
    expect(codigo(await iniciar.ejecutar(solicitud()))).toBe('ok');
  });

  it('abrir sesión exige que el contexto sea la misma cuenta; otra empresa da sin acceso', async () => {
    const ajena = await repos.sesiones.abrir({
      cuentaId,
      empresaId: randomUUID(),
      refresh: secretos.refresh(),
      ip: 'x',
      agente: 'x',
    });
    expect(ajena).toEqual({ ok: false, error: 'sin-acceso' });
    const suplantada = ejecutor.ejecutar({ cuentaId: randomUUID(), empresaId: null }, (tx) =>
      tx.execute(
        sql`SELECT * FROM plataforma.abrir_sesion(${cuentaId}::uuid, NULL, ${randomBytes(32)}, 'x', 'x')`,
      ),
    );
    await expect(suplantada).rejects.toMatchObject({ cause: { code: '42501' } });
  });

  it('gesthor_app no lee sesiones, refresh usados ni cuentas directamente', async () => {
    for (const tabla of [
      'plataforma.sesiones',
      'plataforma.refresh_usados',
      'plataforma.cuentas',
    ]) {
      await expect(app.pool.query(`SELECT 1 FROM ${tabla} LIMIT 1`)).rejects.toMatchObject({
        code: '42501',
      });
    }
  });
});
