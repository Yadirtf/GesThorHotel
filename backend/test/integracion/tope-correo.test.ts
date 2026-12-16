import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  OLVIDO_TOPE_MS,
  sumarIntento,
  TOPE_INTENTOS_CORREO,
} from '../../src/modulos/identidad/dominio/tope-correo';
import { armarSesionesPg, CONTRASENA, codigo, solicitudPara } from './apoyo-sesiones';

/** Tope suave por correo desde cualquier IP (#153) contra PostgreSQL real. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);

let correo = '';
beforeAll(async () => {
  ({ correo } = await s.registrarPersonal());
});

/** Cada intento desde una IP distinta: el freno por pareja nunca salta, solo el tope por correo. */
const desdeOtraIp = (i: number, cambios: Parameters<typeof solicitudPara>[1] = {}) =>
  solicitudPara(correo, { ip: `198.51.100.${i}`, contrasena: 'equivocada otra vez', ...cambios });

describe('tope suave por correo', () => {
  it('cuenta en paralelo sin perder intentos y, pasado el tope, pide Turnstile sin mirar la contraseña', async () => {
    const resultados = await Promise.all(
      Array.from({ length: TOPE_INTENTOS_CORREO + 5 }, (_, i) =>
        s.iniciar.ejecutar(desdeOtraIp(i + 1)),
      ),
    );
    const codigos = resultados.map(codigo);
    expect(codigos.filter((c) => c === 'sesion.credenciales_invalidas')).toHaveLength(
      TOPE_INTENTOS_CORREO,
    );
    expect(codigos.filter((c) => c === 'sesion.verificacion_requerida')).toHaveLength(5);
    // Con la contraseña correcta pero sin reto, tampoco entra: el tope no se salta acertando.
    expect(codigo(await s.iniciar.ejecutar(desdeOtraIp(100, { contrasena: CONTRASENA })))).toBe(
      'sesion.verificacion_requerida',
    );
  });

  it('con el reto resuelto entra, y la clave del tope no guarda el correo', async () => {
    const r = await s.iniciar.ejecutar(
      desdeOtraIp(101, { contrasena: CONTRASENA, verificacionHumana: 'humano' }),
    );
    expect(codigo(r)).toBe('ok');
    expect(s.verificador.llamadas.at(-1)).toMatchObject({ token: 'humano', accion: 'sesion' });
    const { rows } = await s.admin.pool.query<{ clave: Buffer }>(
      'SELECT clave FROM plataforma.topes_correo',
    );
    expect(rows.every((f) => !f.clave.toString('utf8').includes(correo))).toBe(true);
  });

  it('un correo que no existe se cuenta igual: la respuesta no delata cuáles existen', async () => {
    const nadie = `nadie-${randomUUID()}@gesthor.test`;
    for (let i = 0; i < TOPE_INTENTOS_CORREO; i++) {
      await s.iniciar.ejecutar(solicitudPara(nadie, { ip: `192.0.2.${i + 1}` }));
    }
    expect(codigo(await s.iniciar.ejecutar(solicitudPara(nadie, { ip: '192.0.2.200' })))).toBe(
      'sesion.verificacion_requerida',
    );
  });

  it('una hora sin intentos lo olvida', async () => {
    await s.admin.pool.query(
      `UPDATE plataforma.topes_correo SET ultimo_intento = now() - interval '61 minutes'`,
    );
    expect(codigo(await s.iniciar.ejecutar(desdeOtraIp(150)))).toBe(
      'sesion.credenciales_invalidas',
    );
  });

  it('el upsert de TopesPg y sumarIntento del dominio dan lo mismo en cada secuencia', async () => {
    const base = Date.parse('2026-12-15T12:00:00Z');
    // Saltos en ms entre intentos: seguidos, justo en la hora de olvido y pasada la hora.
    const secuencias = [
      [0, 1_000, 1_000, 59_000],
      [0, OLVIDO_TOPE_MS, OLVIDO_TOPE_MS + 1, 0],
      [0, 10, OLVIDO_TOPE_MS - 10, OLVIDO_TOPE_MS + 5_000],
    ];
    for (const saltos of secuencias) {
      const correoSecuencia = `secuencia-${randomUUID()}@gesthor.test`;
      let momento = base;
      let previo: { intentos: number; ultimoIntento: Date } | null = null;
      for (const salto of saltos) {
        momento += salto;
        const ahora = new Date(momento);
        const esperado = sumarIntento(previo, ahora);
        expect(await s.repos.topes.contar(correoSecuencia, ahora)).toBe(esperado);
        previo = { intentos: esperado, ultimoIntento: ahora };
      }
    }
  });
});
