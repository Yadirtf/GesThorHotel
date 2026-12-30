import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { componerSesiones } from '../../src/modulos/identidad/infraestructura/componer-sesiones';
import { armarSesionesPg } from './apoyo-sesiones';
import { apoyoSoporte, type Operador } from './apoyo-soporte';

/** Entrar como el hotel, solo para mirar (#118, migración 0068), con los roles de producción. */
const s = armarSesionesPg();
const p = apoyoSoporte(s);
const purga = componerSesiones.purga(s.ejecutores);
if (!purga) throw new Error('Sin conexión de gesthor_sesion');

let operador: Operador;
let hotelId: string;
beforeEach(async () => {
  operador = await p.operador();
  hotelId = (await p.hotel()).empresaId;
});
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores');
  await s.cerrarConexiones();
});
const ques = async (hotel = hotelId) => (await p.registro(hotel)).map(({ que }) => que);

describe('abrir y cerrar', () => {
  it('sirve solo para ese hotel y esa persona, y el hotel ve entrada y salida', async () => {
    const { resultado, acceso } = await p.abrir(operador, hotelId);
    expect(resultado).toBe('abierto');
    expect(await p.enCurso(operador, hotelId, acceso)).toBe(true);
    expect(await p.enCurso(operador, operador.empresaId, acceso)).toBe(false);
    expect(await p.enCurso(await p.operador(), hotelId, acceso)).toBe(false);
    await p.cerrar(operador);
    await p.cerrar(operador);
    expect(await p.enCurso(operador, hotelId, acceso)).toBe(false);
    expect(await ques()).toEqual(['iniciado', 'terminado:salio']);
    expect(await ques(operador.empresaId)).toEqual([]);
  });

  it('una salida que llega tarde no cierra el que se abrió después', async () => {
    const paso = p.pasoActual();
    const primero = await p.abrir(operador, hotelId, { paso });
    const segundo = await p.abrir(operador, hotelId, { paso: paso + 1 });
    await p.cerrar(operador, primero.acceso);
    expect(await p.enCurso(operador, hotelId, segundo.acceso)).toBe(true);
    await p.cerrar(operador, segundo.acceso);
    expect(await p.enCurso(operador, hotelId, segundo.acceso)).toBe(false);
  });

  it('abrir otro cierra el anterior; el mismo código no sirve dos veces', async () => {
    const paso = p.pasoActual();
    const primero = await p.abrir(operador, hotelId, { paso });
    expect((await p.abrir(operador, hotelId, { paso })).resultado).toBe('reautenticacion');
    const otro = (await p.hotel()).empresaId;
    const segundo = await p.abrir(operador, otro, { paso: paso + 1 });
    expect(await p.enCurso(operador, hotelId, primero.acceso)).toBe(false);
    expect(await p.enCurso(operador, otro, segundo.acceso)).toBe(true);
    expect(await ques()).toEqual(['iniciado', 'terminado:otro']);
  });

  it('dos a la vez con códigos distintos dejan uno solo', async () => {
    const paso = p.pasoActual();
    const [actual, siguiente] = await Promise.all([
      p.abrir(operador, hotelId, { paso }),
      p.abrir(operador, hotelId, { paso: paso + 1 }),
    ]);
    // Si el código más nuevo llegó primero, el otro ya no sirve.
    expect(['abierto', 'reautenticacion']).toContain(actual.resultado);
    expect(siguiente.resultado).toBe('abierto');
    const { rows } = await s.admin.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM plataforma.accesos_soporte WHERE cuenta_id = $1 AND cerrado_en IS NULL`,
      [operador.cuentaId],
    );
    expect(rows).toEqual([{ n: 1 }]);
  });

  it('con otra contraseña o un hotel que no existe no abre ni gasta el código', async () => {
    expect((await p.abrir(operador, hotelId, { hash: 'otra' })).resultado).toBe('reautenticacion');
    const nadie = '99999999-9999-4999-8999-999999999999';
    expect((await p.abrir(operador, nadie)).resultado).toBe('hotel');
    expect((await p.abrir(operador, hotelId)).resultado).toBe('abierto');
  });

  it('quien no es operador, o no dice por qué, no entra', async () => {
    await expect(p.abrir(await p.hotel(), hotelId)).rejects.toThrow();
    const enBlanco = [
      '   corto   ',
      '\n\t'.repeat(20),
      '. . . . . . . . . .',
      '\u3164'.repeat(12),
      'x'.repeat(201),
    ];
    for (const motivo of [...enBlanco, 'La caja\nno cuadra', 'La caja \u202e no cuadra']) {
      await expect(p.abrir(operador, hotelId, { motivo })).rejects.toThrow();
    }
    expect(await ques()).toEqual([]);
  });
});

describe('se termina solo', () => {
  it('al vencer deja de servir, y se anota una vez con la hora en que venció', async () => {
    const { acceso } = await p.abrir(operador, hotelId);
    await p.atrasar(acceso, 50);
    expect(await p.enCurso(operador, hotelId, acceso)).toBe(false);
    await purga.soportes(1000);
    await purga.soportes(1000);
    expect(await ques()).toEqual(['terminado:vencio', 'iniciado']);
    const fin = (await p.registro(hotelId))[0]?.en.getTime() ?? 0;
    expect(Math.abs(Date.now() - 20 * 60_000 - fin)).toBeLessThan(60_000);
  });

  it('salir o entrar a otro cuando ya venció también se cuenta como vencido', async () => {
    const paso = p.pasoActual();
    await p.atrasar((await p.abrir(operador, hotelId, { paso })).acceso, 50);
    await p.cerrar(operador);
    const otro = (await p.hotel()).empresaId;
    await p.atrasar((await p.abrir(operador, otro, { paso: paso + 1 })).acceso, 50);
    await p.abrir(operador, hotelId, { paso: paso + 2 });
    expect(await ques()).toEqual(['terminado:vencio', 'iniciado', 'iniciado']);
    expect(await ques(otro)).toEqual(['terminado:vencio', 'iniciado']);
  });

  it.each([
    [
      'cierra su sesión',
      `UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'cierre' WHERE cuenta_id = $1`,
    ],
    ['deja de ser operador', 'DELETE FROM plataforma.operadores WHERE cuenta_id = $1'],
  ])('si quien entró %s', async (_, cambio) => {
    const { acceso } = await p.abrir(operador, hotelId);
    await s.admin.pool.query(cambio, [operador.cuentaId]);
    expect(await p.enCurso(operador, hotelId, acceso)).toBe(false);
    await purga.soportes(1000);
    expect(await ques()).toEqual(['iniciado', 'terminado:sin-sesion']);
  });

  it('si cerró su sesión y vuelve a entrar, el fin es cuando la cerró, no cuando abrió otro', async () => {
    const paso = p.pasoActual();
    const { acceso } = await p.abrir(operador, hotelId, { paso });
    await p.atrasar(acceso, 20);
    await s.admin.pool.query(
      `UPDATE plataforma.sesiones SET revocada_en = now() - interval '10 minutes', motivo_revocacion = 'cierre' WHERE id = $1`,
      [operador.sesionId],
    );
    const vuelve = { ...operador, sesionId: await p.otraSesion(operador) };
    await p.abrir(vuelve, (await p.hotel()).empresaId, { paso: paso + 1 });
    const fin = (await p.registro(hotelId)).find(({ que }) => que.startsWith('terminado'));
    expect(fin?.que).toBe('terminado:sin-sesion');
    expect(Math.abs(Date.now() - 10 * 60_000 - (fin?.en.getTime() ?? 0))).toBeLessThan(60_000);
  });

  it('la tarea no toca los que siguen en curso', async () => {
    const { acceso } = await p.abrir(operador, hotelId);
    await purga.soportes(1000);
    expect(await p.enCurso(operador, hotelId, acceso)).toBe(true);
  });
});

describe('lo que la API de negocio no puede', () => {
  const comoApp = (texto: string) =>
    s.ejecutores.app?.ejecutar({ cuentaId: operador.cuentaId, empresaId: hotelId }, (tx) =>
      tx.execute(sql.raw(texto)),
    );
  it.each([
    'SELECT * FROM plataforma.accesos_soporte',
    'SELECT plataforma.cerrar_soporte(gen_random_uuid(), NULL)',
    'SELECT plataforma.terminar_soportes_vencidos(10)',
    `INSERT INTO plataforma.outbox (tipo, version, carga) VALUES ('identidad.soporte-iniciado', 1, '{}')`,
  ])('%s', async (texto) => {
    await expect(comoApp(texto)).rejects.toThrow();
  });
});
