import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { consultar } from './apoyo-habitaciones';
import { enviar } from './apoyo-oferta';
import { codigoApp, codigoMalo, olvidarPaso } from './apoyo-segundo-factor';
import {
  abrir,
  accesoDe,
  cerrar,
  conTokenEn,
  limpiarSoporte,
  MOTIVO,
  type Operador,
  persona,
  registroDe,
  SOPORTE,
  visita,
} from './apoyo-soporte';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Fuerza bruta, topes y carreras al entrar como el hotel (#118, ADR-0044). */
const { hotelA, hotelB } = inject('entorno');
const RUTA = '/api/v1/habitaciones';
const personas: Operador[] = [];
usarIpsDesde(64_200);
afterAll(() => limpiarSoporte(personas));
async function nueva(): Promise<Operador> {
  const p = await persona();
  personas.push(p);
  return p;
}
const accesosDe = (quien: Operador) =>
  consultar<{ id: string; abierto: boolean }>(
    'SELECT id, cerrado_en IS NULL AS abierto FROM plataforma.accesos_soporte WHERE cuenta_id = $1',
    [quien.cuentaId],
  );
const suyos = async (quien: Operador) =>
  (await Promise.all([hotelA, hotelB].map((h) => registroDe(h.empresaId))))
    .flat()
    .filter((e) => e.usuario_id === quien.cuentaId);
const codigos = (rs: readonly Respuesta[]) => rs.map((r) => r.json?.codigo ?? r.estado);

describe('fuerza bruta', () => {
  it('desde muchas redes: el freno cierra al quinto, también para el código bueno, y luego el tope por hora', async () => {
    const quien = await nueva();
    const rs: Respuesta[] = [];
    for (let i = 0; i < 9; i += 1)
      rs.push(await abrir(quien, hotelB.empresaId, { codigo: codigoMalo(quien.secreto, i * 7) }));
    expect(codigos(rs).filter((c) => c === 'cuenta.reautenticacion_invalida')).toHaveLength(4);
    expect(new Set(codigos(rs.slice(4)))).toEqual(new Set(['cuenta.bloqueada']));
    expect(Number(rs[8]!.cabeceras['retry-after'])).toBeGreaterThan(0);
    // El décimo, con todo bien, sigue frenado; el undécimo ya ni se mira.
    expect((await abrir(quien, hotelB.empresaId)).json?.codigo).toBe('cuenta.bloqueada');
    const tope = await abrir(quien, hotelB.empresaId);
    expect([tope.estado, tope.json?.codigo]).toEqual([429, 'solicitud.limite_cuenta']);
    expect(await accesosDe(quien)).toEqual([]);
  });

  it('todos a la vez no dan más intentos', async () => {
    const quien = await nueva();
    await olvidarPaso(quien.cuentaId);
    const rs = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        enviar(quien.token, 'POST', SOPORTE, {
          ...{ hotelId: hotelB.empresaId, motivo: MOTIVO, contrasena: quien.contrasena },
          codigo: codigoMalo(quien.secreto, i * 11),
        }),
      ),
    );
    const mirados = codigos(rs).filter((c) => c === 'cuenta.reautenticacion_invalida');
    expect(mirados.length).toBeLessThanOrEqual(5);
    expect(rs.every((r) => [403, 429].includes(r.estado))).toBe(true);
    expect((await abrir(quien, hotelB.empresaId)).estado).toBe(429);
  });

  it('sin la contraseña no se averigua si un hotel existe', async () => {
    const quien = await nueva();
    const [real, inventado] = [
      await abrir(quien, hotelB.empresaId, { contrasena: 'otra-clave-larga' }),
      await abrir(quien, randomUUID(), { contrasena: 'otra-clave-larga' }),
    ];
    expect([real.estado, real.json]).toEqual([inventado.estado, inventado.json]);
  });

  it('diez aperturas buenas por hora: la undécima no, y la última sigue sirviendo y se puede cerrar', async () => {
    const quien = await nueva();
    let ultima!: Awaited<ReturnType<typeof visita>>;
    for (let i = 0; i < 10; i += 1) ultima = await visita(quien, i % 2 ? hotelA : hotelB);
    const r = await abrir(quien, hotelB.empresaId);
    expect([r.estado, r.json?.codigo]).toEqual([429, 'solicitud.limite_cuenta']);
    expect((await ultima.llamar('GET', RUTA)).estado).toBe(200);
    expect((await cerrar(quien.token)).estado).toBe(204);
    expect((await ultima.llamar('GET', RUTA)).estado).toBe(401);
  });
});

describe('a la vez', () => {
  it('una ráfaga de aperturas deja una sola viva, con su entrada y su salida anotadas una vez', async () => {
    const quien = await nueva();
    await olvidarPaso(quien.cuentaId);
    const rs = await Promise.all(
      [-1, 0, 1, -1, 0, 1, 0, 1].map((paso, i) =>
        enviar(quien.token, 'POST', SOPORTE, {
          hotelId: (i % 2 ? hotelA : hotelB).empresaId,
          ...{ motivo: MOTIVO, contrasena: quien.contrasena },
          codigo: codigoApp(quien.secreto, paso),
        }),
      ),
    );
    const tokens = rs.filter((r) => r.estado === 200).map((r) => r.json!.tokenAcceso as string);
    expect(rs.every((r) => [200, 403, 429].includes(r.estado))).toBe(true);
    // Cada código sirve una vez: tres pasos, tres accesos como mucho.
    expect(tokens.length).toBeGreaterThanOrEqual(1);
    expect(tokens.length).toBeLessThanOrEqual(3);
    const accesos = await accesosDe(quien);
    expect(accesos).toHaveLength(tokens.length);
    const [viva, ...mas] = accesos.filter((a) => a.abierto);
    expect(mas).toEqual([]);
    for (const token of tokens) {
      const deA = JSON.stringify(JSON.parse(leer(token))).includes(hotelA.empresaId);
      const { estado } = await conTokenEn(token, (deA ? hotelA : hotelB).sedeId)('GET', RUTA);
      expect(estado).toBe(accesoDe(token) === viva?.id ? 200 : 401);
    }
    const fines = (await suyos(quien)).filter((e) => e.tipo.endsWith('terminado'));
    expect(fines.map((e) => e.carga.cierre)).toEqual(tokens.slice(1).map(() => 'otro'));
  });

  it('salir, vencer y la tarea que anota los vencidos, juntos: un solo fin', async () => {
    const quien = await nueva();
    const { token, llamar } = await visita(quien, hotelB);
    await consultar(
      `UPDATE plataforma.accesos_soporte SET abierto_en = abierto_en - (vence_en - now() - interval '300 ms'),
              vence_en = now() + interval '300 ms' WHERE id = $1`,
      [accesoDe(token)],
    );
    const espera = (ms: number) => new Promise((listo) => setTimeout(listo, ms));
    await Promise.all(
      Array.from({ length: 24 }, async (_, i) => {
        await espera(150 + i * 12);
        return i % 2
          ? cerrar(quien.token)
          : consultar('SELECT plataforma.terminar_soportes_vencidos(1000)', []);
      }),
    );
    expect((await llamar('GET', RUTA)).estado).toBe(401);
    const fines = (await suyos(quien)).filter((e) => e.tipo.endsWith('terminado'));
    expect(fines).toHaveLength(1);
    expect(['salio', 'vencio']).toContain(fines[0]!.carga.cierre);
  });
});
const leer = (token: string) => Buffer.from(token.split('.')[1]!, 'base64url').toString();
