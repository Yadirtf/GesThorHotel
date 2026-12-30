import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { limpiarCierres, reservada } from './apoyo-cierre';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import {
  contador,
  entre,
  FUGA_INFORMES,
  INFORME,
  leido,
  SEMANA,
  sinCifras,
  ver,
} from './apoyo-informes';
import type { Llamar } from './apoyo-invitaciones';
import { limpiasEnVenta } from './apoyo-llegadas';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Fechas hostiles, lo que se escapa y el tope del informe de ocupación (#110). */
const { hotelA, origen } = inject('entorno');
const BUENA = '2026-01-05';
let personal: Empleado[];
let turno = 0;
/** Rota las cuentas: cada una tiene 30 por minuto. */
const uno = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;

usarIpsDesde(55040);
beforeAll(async () => {
  await limpiarCierres();
  personal = [];
  for (let i = 0; i < 5; i += 1) personal.push(await contador());
});
afterAll(async () => {
  await despedir();
  await limpiarCierres();
});

describe('fechas', () => {
  it('imposibles, enormes o con trampa: 400, nunca 500', async () => {
    const marca = registroDesde().length;
    for (const mala of [
      ...['2026-02-30', '2025-02-29', '2026-13-01', '2026-00-10', '0000-00-00', '2026-1-5'],
      ...['infinity', '-infinity', 'today', 'now', 'epoch', 'null', 'NaN', '0', '-2026-01-05'],
      ...['20260105', '2026/01/05', '+026-01-05', '2026-01-5Z', '2026-01-05T00:00:00Z', '1e9'],
      ...['99999-12-31', '275760-09-13', '9999-12-31', '2101-01-01', '2019-12-31'],
      ...['%00', '2026-01-05%00', '2026-01%00-05', '%20', '2026-01-05%0A', '%EF%BB%BF2026-01-05'],
      ...['%EF%BC%92026-01-05', '%D9%A2026-01-05', '2026%E2%80%9101-05', '%F0%9F%8F%A8', '%FF%FE'],
      ...["'%20OR%201=1--", "2026-01-05'", '$1', '{{7*7}}', '%25s', 'x'.repeat(4000)],
    ])
      for (const ruta of [entre(mala, BUENA), entre(BUENA, mala)]) {
        const r = await uno()('GET', ruta);
        sinCifras(r, 400, mala.slice(0, 40));
        expect(r.texto.length, mala.slice(0, 40)).toBeLessThan(600);
      }
    expect(registroDesde(marca)).not.toMatch(FUGA_INFORMES);
  });

  it('repetidas, en arreglo, en objeto, sin una, con otro nombre o contaminando el prototipo: 400', async () => {
    for (const consulta of [
      ...['', 'desde=', `desde=${BUENA}`, `hasta=${BUENA}`, `desde=&hasta=${BUENA}`],
      ...[`desde=${BUENA}&desde=${BUENA}&hasta=${BUENA}`, `desde[]=${BUENA}&hasta=${BUENA}`],
      ...[`desde[0]=${BUENA}&hasta=${BUENA}`, `desde[$gt]=${BUENA}&hasta=${BUENA}`],
      ...[`DESDE=${BUENA}&hasta=${BUENA}`, `desde=${BUENA};hasta=${BUENA}`],
      ...['__proto__[x]=1', '__proto__=1', 'constructor=1', 'limite=9999', 'usuarioId=1'].map(
        (extra) => `desde=${BUENA}&hasta=${BUENA}&${extra}`,
      ),
    ])
      sinCifras(await uno()('GET', `${INFORME}?${consulta}`), 400, consulta);
  });

  it('366 días sí y 367 no, con y sin año bisiesto; al revés o fuera de los límites tampoco', async () => {
    for (const [desde, hasta, codigo] of [
      ['2024-01-01', '2024-12-31', 366],
      ['2025-01-01', '2026-01-01', 366],
      ['2020-01-01', '2020-01-01', 1],
      ['2100-01-01', '2100-12-31', 365],
      ['2024-02-29', '2024-02-29', 1],
      ['2024-01-01', '2025-01-01', 'informes.periodo_largo'],
      ['2025-01-01', '2026-01-02', 'informes.periodo_largo'],
      ['2020-01-01', '2100-12-31', 'informes.periodo_largo'],
      ['2026-01-06', '2026-01-05', 'informes.fechas_invalidas'],
      ['2100-12-31', '2101-01-01', 'informes.fechas_invalidas'],
    ] as const) {
      const r = await uno()('GET', entre(desde, hasta));
      if (typeof codigo === 'number') expect(leido(r, desde).dias).toHaveLength(codigo);
      else {
        sinCifras(r, 400, `${desde} ${hasta}`);
        expect(r.json?.codigo).toBe(codigo);
      }
    }
  });
});

describe('lo que se escapa', () => {
  it('ni quién reservó, ni el número, ni ids: tampoco en el registro', async () => {
    const marca = registroDesde().length;
    const { ids } = await limpiasEnVenta(await como('dueno'), 1);
    const id = await reservada(hotelA.empresaId, ids[0]!);
    const [reserva] = await consultar<{ numero: number }>(
      'SELECT numero FROM reservas WHERE id = $1',
      [id],
    );
    const e = personal[0]!;
    const r = await e.llamar('GET', SEMANA);
    expect(leido(r).cumplido.vendidas).toBe(1);
    for (const dato of [id, String(reserva!.numero), e.cuentaId, e.miembroId, hotelA.sedeId])
      expect(r.texto).not.toContain(dato);
    const registro = registroDesde(marca);
    for (const dato of [id, String(reserva!.numero), e.cuentaId, e.token])
      expect(registro).not.toContain(dato);
  });

  it('otro origen no puede leerlo y la respuesta lleva sus cabeceras', async () => {
    const con = (Origin: string) =>
      pedir('GET', SEMANA, {
        cabeceras: {
          ...{ Origin, Authorization: `Bearer ${personal[1]!.token}` },
          'X-Gesthor-Sede': hotelA.sedeId,
        },
      });
    for (const ajeno of ['https://malo.test', 'null', `${origen}.malo.test`])
      expect((await con(ajeno)).cabeceras['access-control-allow-origin'], ajeno).toBeUndefined();
    const { cabeceras } = await con(origen);
    expect(cabeceras['access-control-allow-origin']).toBe(origen);
    expect(cabeceras['x-content-type-options']).toBe('nosniff');
  });
});

it('30 por minuto y por cuenta, desde cualquier red y sede; a otra no la frena', async () => {
  const [ana, luz] = [await contador(), await contador()];
  const redes = Array.from({ length: 8 }, () => conToken(ana.token, hotelA.sedeId));
  const vistas: Respuesta[] = await Promise.all(
    // Alterna buenas y malas: las que dan 400 también cuentan.
    Array.from({ length: 40 }, (_, i) =>
      redes[i % 8]!('GET', i % 2 ? SEMANA : `${INFORME}?desde=x&hasta=x`),
    ),
  );
  const { 200: buenas = 0, 400: malas = 0, 429: frenadas } = estados(vistas);
  expect([buenas + malas, frenadas]).toEqual([30, 10]);
  for (const r of vistas.filter((x) => x.estado === 429)) {
    sinCifras(r, 429, 'tope');
    expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
    expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
  }
  await ver(luz.llamar);
});
