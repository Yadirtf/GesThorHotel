import { randomUUID } from 'node:crypto';
import { describe, expect, inject, it } from 'vitest';
import {
  AUDITORIA,
  conHoy,
  conToken,
  cursor,
  FUGA_AUDITORIA,
  hoy,
  movimientosDe,
  registroEnBase,
} from './apoyo-auditoria';
import { consultar, estados, limpio, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { como, tokenDe } from './apoyo-sedes';
import { deLaApp, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Entradas hostiles al registro de actividad (#67): filtros, cursor, User-Agent y ráfagas. */
const { hotelA } = inject('entorno');
usarIpsDesde(115);
const i = randomUUID();
const ahora = new Date().toISOString();

const rechazada = (r: Respuesta, muestra: string) => {
  limpio(r, 400, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_AUDITORIA);
};
/** Todas dan 400 limpio. Los casos se reparten entre dos dueños: cada cuenta admite 60 por minuto. */
const probar = async (llamar: Llamar, consultas: readonly string[]) => {
  for (const c of consultas) rechazada(await llamar('GET', c), c.slice(0, 200));
};

describe('auditoría: filtros hostiles', () => {
  it('fechas raras, al revés, larguísimas o que no existen: 400', async () => {
    const pares = [
      ['', ''],
      ['2026-02-30', '2026-03-01'],
      ['2026-13-01', '2026-13-02'],
      ['0000-01-01', '0000-01-02'],
      ['1999-12-31', '2000-01-01'],
      ['2100-12-31', '2101-01-01'],
      ['2026-03-02', '2026-03-01'],
      ['2026-01-01', '2026-04-03'],
      ['+002026-01', '2026-01-02'],
      ['infinity', 'infinity'],
      ['2026-1-1', '2026-1-2'],
      ['%00', '%00'],
      ["2026'--", '2026-01-01'],
      ['２０２６-０１-０１', '2026-01-01'],
      ['9'.repeat(5_000), '2026-01-01'],
    ].map(([d, h]) => `${AUDITORIA}?desde=${encodeURIComponent(d!)}&hasta=${h}`);
    await probar(await como('dueno'), [AUDITORIA, `${AUDITORIA}?desde=${hoy()}`, ...pares]);
  });

  it('parámetros repetidos, anidados o de más: 400', async () => {
    await probar(await como('dueno'), [
      ...[
        'grupo=equipo&grupo=precios',
        'grupo[]=equipo',
        'grupo=',
        'grupo=EQUIPO',
        'grupo=constructor',
        "grupo=equipo'%20OR%201=1--",
        'desde=2026-01-01',
        'miembroId=1',
        `miembroId=${i}&miembroId=${i}`,
        `miembroId=${i}'%20OR%20'1'='1`,
        'miembroId=',
        `empresaId=${i}`,
        `usuarioId=${i}`,
        `sedeId=${i}`,
        'cuantos=100000',
        'pagina=2',
        '__proto__=1',
        '__proto__[esDueno]=1',
      ].map(conHoy),
    ]);
  });

  it('un cursor alterado, enorme o con SQL: 400', async () => {
    const malos = [
      '',
      'x',
      '%00',
      "'%20OR%201=1--",
      'A'.repeat(201),
      'A'.repeat(7_000),
      ...[
        'null',
        '[]',
        '{}',
        '{"e":',
        '[['.repeat(60),
        { e: ahora },
        { i },
        { e: ahora, i, empresa: i },
        { e: ahora, i: "' OR 1=1 --" },
        { e: "2026-01-01'; DROP TABLE auditoria;--", i },
        { e: Date.now(), i },
        { e: 'infinity', i },
        { e: '2026-02-30T00:00:00.000Z', i },
        { e: '2026-01-01T24:00:00.000Z', i },
        { e: '+275760-09-13T00:00:00.000Z', i },
        { e: [ahora], i },
      ].map(cursor),
    ].map((c) => conHoy(`cursor=${c}`));
    await probar(await como('dueno', 'hotelB'), [
      ...malos,
      conHoy(`cursor=${cursor({ e: ahora, i })}&cursor=${cursor({ e: ahora, i })}`),
    ]);
  });

  it('un cursor bien formado con una fecha límite nunca tumba la consulta', async () => {
    const dueno = await como('dueno', 'hotelB');
    const marca = registroDesde().length;
    const rs: [string, Respuesta][] = [];
    for (const e of [
      '9999-12-31T23:59:59.999Z',
      '0001-01-01T00:00:00.000Z',
      '0000-01-01T00:00:00.000Z',
    ])
      rs.push([e, await dueno('GET', conHoy(`cursor=${cursor({ e, i })}`))]);
    for (const [e, r] of rs) {
      expect([200, 400], `cursor ${e}`).toContain(r.estado);
      expect(r.texto).not.toMatch(FUGA_AUDITORIA);
    }
    expect(registroDesde(marca)).not.toMatch(/Failed query|out of range/);
  });
});

describe('auditoría: User-Agent hostil', () => {
  it('solo queda «celular», «computador» o nada, y nunca lo que se mandó', async () => {
    const { correo, contrasena, empresaId } = {
      ...hotelA.recepcion,
      empresaId: hotelA.empresaId,
    };
    const casos: [string | undefined, string | null][] = [
      [undefined, null],
      ['', null],
      ["celular', true); DROP TABLE auditoria;--", null],
      ['celular', null],
      ['Mozilla/', 'computador'],
      ["Mozilla/5.0 ' || pg_sleep(5) || ' iPhone", 'celular'],
      [`Mozilla/${'a'.repeat(9_000)}Mobi`, 'computador'],
      ['Mozilla/5.0 \u00ff\u00fe Android', 'celular'],
      [`Mozilla/${'(Mobi'.repeat(1_500)}`, 'celular'],
    ];
    const antes = (await registroEnBase(empresaId, 'identidad.sesion-abierta')).length;
    // Desde 127.0.0.1, que ipNueva nunca da: gasta casi todo su cupo de entrar sin quitárselo a otro archivo.
    for (const [agente] of casos) {
      const r = await pedir('POST', '/api/v1/sesion', {
        cuerpo: { correo, contrasena },
        cabeceras: { ...deLaApp(), ...(agente === undefined ? {} : { 'User-Agent': agente }) },
        desde: 1,
      });
      limpio(r, 200, String(agente).slice(0, 60));
    }
    const nuevas = (await registroEnBase(empresaId, 'identidad.sesion-abierta')).slice(antes);
    expect(nuevas.map((f) => f.dispositivo)).toEqual(casos.map(([, esperado]) => esperado));
    expect(nuevas.map((f) => f.todo).join()).not.toMatch(/Mozilla|DROP|127\.0\.0/);
  });
});

describe('auditoría: ráfaga', () => {
  it('una cuenta no pasa de 60 por minuto aunque cambie de IP', async () => {
    // Con una dueña de paso: agotar el cupo de la sembrada dejaría sin consultar a los demás archivos.
    const { miembroId } = hotelA.administrador;
    const marcar = (esDueno: boolean) =>
      consultar('UPDATE miembros SET es_dueno = $2 WHERE id = $1', [miembroId, esDueno]);
    const llamar = conToken(await tokenDe('administrador'), 'hotelA');
    await marcar(true);
    let rs: Respuesta[];
    try {
      rs = await Promise.all(Array.from({ length: 70 }, () => llamar('GET', conHoy())));
    } finally {
      await marcar(false);
    }
    const n = estados(rs);
    expect(n).toEqual({ 200: 60, 429: 10 });
    for (const r of rs.filter((x) => x.estado === 429)) {
      expect(r.json).toMatchObject({ codigo: 'solicitud.limite_cuenta' });
      expect(movimientosDe(r)).toEqual([]);
    }
  });
});
