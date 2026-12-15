import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  contarIntento,
  type EstadoFreno,
  OLVIDO_MS,
} from '../../src/modulos/identidad/dominio/freno-acceso';
import { armarSesionesPg, codigo, solicitudPara } from './apoyo-sesiones';

/** Ataques a la capa de sesión (#59, ADR-0012) contra PostgreSQL real. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);

let correo = '';
let cuentaId = '';
beforeAll(async () => {
  ({ correo, cuentaId } = await s.registrarCuenta());
});

const hash = () => randomBytes(32);
const rechazaComo = (conexion: typeof s.app, consulta: string, valores: unknown[] = []) =>
  expect(conexion.pool.query(consulta, valores)).rejects.toMatchObject({ code: '42501' });

describe('quién puede emitir sesiones', () => {
  it('gesthor_app (el rol de los módulos de negocio) no lee credenciales ni abre, rota o cierra sesiones', async () => {
    await rechazaComo(s.app, 'SELECT * FROM plataforma.leer_credencial($1)', [correo]);
    await rechazaComo(
      s.app,
      `SELECT * FROM plataforma.abrir_sesion($1, NULL, $2, 'pwd', 'x', 'x')`,
      [cuentaId, hash()],
    );
    await rechazaComo(s.app, 'SELECT * FROM plataforma.rotar_sesion($1, $2)', [hash(), hash()]);
    await rechazaComo(s.app, 'SELECT plataforma.cerrar_sesion($1)', [hash()]);
    for (const tabla of ['sesiones', 'refresh_usados', 'cuentas', 'frenos_acceso']) {
      await rechazaComo(s.app, `SELECT 1 FROM plataforma.${tabla} LIMIT 1`);
    }
  });

  it('gesthor_sesion solo tiene sus funciones: no lee tablas ni la sesión de otra petición', async () => {
    for (const tabla of ['sesiones', 'refresh_usados', 'cuentas', 'pertenencias']) {
      await rechazaComo(s.conexionSesion, `SELECT 1 FROM plataforma.${tabla} LIMIT 1`);
    }
    await rechazaComo(s.conexionSesion, 'SELECT plataforma.sesion_vigente($1)', [randomUUID()]);
    await rechazaComo(s.conexionSesion, 'SELECT 1 FROM public.empresas LIMIT 1');
  });

  it('abrir sesión en una empresa donde la cuenta no es miembro: sin acceso', async () => {
    const ajena = await s.repos.sesiones.abrir({
      cuentaId,
      empresaId: randomUUID(),
      refresh: s.secretos.refresh(),
      metodo: 'pwd',
      ip: 'x',
      agente: 'x',
    });
    expect(ajena).toEqual({ ok: false, error: 'sin-acceso' });
  });
});

describe('sesiones y freno', () => {
  it('una ráfaga en paralelo: tras el 5.º fallo nadie más comprueba la contraseña, ni la correcta', async () => {
    const ip = '198.51.100.200';
    const mala = solicitudPara(correo, { ip, contrasena: 'no es la frase' });
    const resultados = await Promise.all(Array.from({ length: 8 }, () => s.iniciar.ejecutar(mala)));
    const codigos = resultados.map(codigo);
    expect(codigos.filter((c) => c === 'sesion.credenciales_invalidas')).toHaveLength(4);
    expect(codigos.filter((c) => c === 'sesion.bloqueada')).toHaveLength(4);
    // Solo se contaron los 5 que llegaron antes del bloqueo; los demás ni se miraron.
    expect((await s.repos.frenos.leer(correo, ip))?.fallos).toBe(5);
    expect(codigo(await s.iniciar.ejecutar(solicitudPara(correo, { ip })))).toBe(
      'sesion.bloqueada',
    );
  });

  it('el freno en SQL da los mismos bloqueos que el dominio, y olvida desde el fin del bloqueo', async () => {
    const correoFicticio = `${randomUUID()}@ejemplo.com`;
    const ip = '198.51.100.201';
    let enDominio: EstadoFreno | null = null;
    let ahora = new Date('2026-01-01T00:00:00Z');
    for (let n = 0; n < 12; n += 1) {
      const esperado = contarIntento(enDominio, ahora);
      enDominio = esperado.estado;
      const real = await s.repos.frenos.contarIntento(correoFicticio, ip, ahora);
      expect(real).toEqual(esperado.intento);
      // El siguiente intento llega justo cuando el bloqueo termina (o 1 s después si no lo hay).
      ahora = new Date((real.bloqueadoHasta ?? ahora).getTime() + 1_000);
    }
    // 15 minutos después del fin del último bloqueo, el contador vuelve a empezar.
    const tras = new Date(ahora.getTime() + OLVIDO_MS);
    expect(await s.repos.frenos.contarIntento(correoFicticio, ip, tras)).toEqual({
      yaBloqueado: false,
      bloqueadoHasta: null,
    });
    expect((await s.repos.frenos.leer(correoFicticio, ip))?.fallos).toBe(1);
  });

  it('entrar con la cookie de otra sesión en el navegador cierra esa sesión', async () => {
    const primera = await s.iniciar.ejecutar(solicitudPara(correo));
    if (!primera.ok) throw new Error(primera.error.codigo);
    const segunda = await s.iniciar.ejecutar(
      solicitudPara(correo, { refreshAnterior: primera.valor.refresh }),
    );
    expect(codigo(segunda)).toBe('ok');
    expect(await s.autenticar.ejecutar(primera.valor.acceso.token)).toBeNull();
  });

  it('renovar conserva cómo se entró: una sesión con segundo factor no pasa a contraseña', async () => {
    const inicio = await s.iniciar.ejecutar(solicitudPara(correo));
    if (!inicio.ok) throw new Error(inicio.error.codigo);
    const sid = (await s.firmador?.verificar(inicio.valor.acceso.token))?.sesionId;
    await s.admin.pool.query(`UPDATE plataforma.sesiones SET metodo = 'otp' WHERE id = $1`, [sid]);
    const renovada = await s.renovar.ejecutar(inicio.valor.refresh);
    if (!renovada.ok) throw new Error(renovada.error.codigo);
    expect((await s.firmador?.verificar(renovada.valor.acceso.token))?.metodo).toBe('otp');
  });
});
