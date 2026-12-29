import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { sinCambios } from './apoyo-cambios';
import { dia } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { personalCon } from './apoyo-estados';
import { ver } from './apoyo-folios';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { enSede } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import {
  FUGA_SALIDAS,
  niega,
  quienesSalen,
  type QuienesSalen,
  rutaSalida,
  salir,
  sinFuga,
  sinSalir,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Irse antes de lo reservado (#102, ADR-0036): quién puede, de qué sede, con qué ids y con qué cuerpos. */
const { hotelA, hotelB } = inject('entorno');
const NO_ESTA = 'folio.reserva_no_encontrada';
const CAMBIO = 'salida.cambio_la_cuenta';
const marca = registroDesde().length;
const TRES = { entrada: dia(-1), salida: dia(2), totalVisto: '360000.00' };
let [rosa, eva, leo, enPlaya, enB]: Empleado[] = [];
let h: QuienesSalen;
let id: string;

const ruta = (reservaId: string) => `${rutaSalida(reservaId)}/anticipada`;
const justo = { salida: dia(0), totalVisto: '120000.00', versionVista: 2 };
const irse = (llamar: Llamar, reservaId: string, cuerpo: unknown = justo) =>
  llamar('PUT', ruta(reservaId), cuerpo);
const intacto = (trabajo: () => Promise<void>) => sinSalir(() => sinCambios(trabajo));

usarIpsDesde(44544);
beforeAll(async () => {
  await limpiarPines();
  await limpiarTraslados();
  h = await quienesSalen(await como('dueno'), 8);
  [rosa, eva, leo] = await recepcionistas(3);
  [enPlaya] = await recepcionistas(1, 'hotelA', hotelA.sedeSinRol);
  [enB] = await recepcionistas(1, 'hotelB');
  ({ id } = await h.debiendo(rosa!.llamar, TRES));
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarTraslados();
});

describe('quién puede', () => {
  it('sin sesión o con un token torcido, 401; quien no maneja cuentas, 403 exista o no', () =>
    intacto(async () => {
      const [cabeza, , firma] = rosa!.token.split('.');
      const otro = Buffer.from(JSON.stringify({ sub: rosa!.cuentaId, exp: 9e9 }));
      const torcido = `Bearer ${cabeza}.${otro.toString('base64url')}.${firma}`;
      for (const Authorization of ['', 'Bearer x', torcido]) {
        const cabeceras = { Authorization, 'X-Gesthor-Sede': hotelA.sedeId };
        const r = await pedir('PUT', ruta(id), { cuerpo: justo, cabeceras, desde: ipNueva() });
        sinFuga(r, 401, Authorization.slice(0, 12));
      }
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const r of [id, randomUUID()]) sinFuga(await irse(llamar, r), 403, rol);
      }
    }));

  it('otra sede u otro hotel: igual que una inventada, y la sede ajena 403', () =>
    intacto(async () => {
      const [jefa] = await administradoras(1);
      const alla = enSede(jefa!.token, hotelA.sedeSinRol);
      expect([403, 404]).toContain((await irse(alla, id)).estado);
      for (const { llamar } of [enPlaya!, enB!]) {
        const deA = await irse(llamar, id);
        niega(deA, 404, NO_ESTA);
        expect(deA.texto).toBe((await irse(llamar, randomUUID())).texto);
      }
      for (const [quien, sede] of [
        [enB!, hotelA.sedeId],
        [enPlaya!, hotelA.sedeId],
        [rosa!, hotelA.sedeSinRol],
        [rosa!, hotelB.sedeId],
      ] as const)
        sinFuga(await irse(enSede(quien.token, sede), id), 403, 'sede');
    }));

  it('con PIN pide la contraseña, exista o no; y la que llegó hoy no sale hoy con PIN', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const conPin = enSede((await abrirConPin(caja.cookie, await personaConPin())).token);
    await intacto(async () => {
      for (const r of [id, randomUUID(), 'x'])
        niega(await irse(conPin, r), 403, 'cuenta.requiere_contrasena');
      for (const [metodo, donde] of [
        ['PUT', `${rutaSalida(id)}/ANTICIPADA`],
        ['PUT', `${ruta(id)}/`],
        ['PUT', `${rutaSalida(id)}/%61nticipada`],
      ] as const)
        expect([403, 404], `${metodo} ${donde}`).toContain(
          (await conPin(metodo, donde, justo)).estado,
        );
    });
    const hoy = await h.pagada(rosa!.llamar, { entrada: dia(0), salida: dia(1) });
    niega(await salir(conPin, hoy.id), 409, 'salida.antes_de_tiempo');
    sinFuga(await salir(rosa!.llamar, hoy.id), 200, 'con contraseña');
  });
});

describe('el cuerpo', () => {
  it('fechas y totales torcidos o campos de más: 400', () =>
    intacto(async () => {
      const con = (cambios: object): unknown => ({ ...justo, ...cambios });
      const malos: unknown[] = [
        ...[
          null,
          [],
          {},
          'x',
          { salida: dia(0) },
          { totalVisto: '120000.00' },
          { ...justo, versionVista: '2' },
        ],
        ...['', 'hoy', '2026-02-30', '2026-13-01', `${dia(0)}T00:00:00Z`, `${dia(0)} `].map((s) =>
          con({ salida: s }),
        ),
        ...['20261229', '29/12/2026', '0000-00-00', '２０２６-12-29'].map((s) =>
          con({ salida: s }),
        ),
        ...[null, 1, 1e12, [dia(0)], { a: 1 }, true, `${dia(0)}'; --`].map((s) =>
          con({ salida: s }),
        ),
        ...[null, 120000, ['120000.00'], '120000', '120000.0', '120000.000'].map((t) =>
          con({ totalVisto: t }),
        ),
        ...['-120000.00', '+120000.00', '1.2e5', '120.000,00', '١٢٠٠٠٠.00', '120000.00\n'].map(
          (t) => con({ totalVisto: t }),
        ),
        ...['NaN', '0x1d4c0.00', `${'9'.repeat(17)}.00`, '9'.repeat(5000)].map((t) =>
          con({ totalVisto: t }),
        ),
        ...['empresaId', 'sedeId', 'reservaId', 'forzar', 'version', 'entrada', 'primeraNoche'].map(
          (k) => con({ [k]: id }),
        ),
        JSON.parse(
          `{"salida":"${dia(0)}","totalVisto":"120000.00","versionVista":2,"__proto__":{"a":1}}`,
        ),
      ];
      // El tope es de 20 por minuto y cuenta.
      const quienes = await recepcionistas(4);
      for (const [i, c] of malos.entries())
        sinFuga(await irse(quienes[i % 4]!.llamar, id, c), 400, JSON.stringify(c).slice(0, 90));
    }));

  it('una fecha o un total que no son los que se le dijeron: 409 sin decir cuáles son', () =>
    intacto(async () => {
      for (const salida of ['0001-01-01', '1900-01-01', dia(-2), dia(-1), dia(1), '9999-12-31'])
        niega(await irse(leo!.llamar, id, { ...justo, salida }), 409, CAMBIO, salida);
      for (const totalVisto of [
        '0.00',
        `${'9'.repeat(16)}.99`,
        '119999.99',
        '120000.01',
        '0120000.00',
        '240000.00',
      ])
        niega(await irse(leo!.llamar, id, { ...justo, totalVisto }), 409, CAMBIO, totalVisto);
      for (const r of ['x', `${id}'--`, '%00', '..%2f..'])
        expect([400, 404], r).toContain((await irse(leo!.llamar, r)).estado);
    }));
});

it('la respuesta es la cuenta de siempre y el evento no nombra a nadie', async () => {
  const r = await irse(eva!.llamar, id.toUpperCase());
  sinFuga(r, 200, 'irse');
  expect(r.json).toEqual((await ver(eva!.llamar, id)).json);
  expect(r.json).toMatchObject({ saldo: '120000.00', saleDesde: dia(-1), siSeVaHoy: null });
  expect(r.cabeceras['cache-control']).toBe('no-store');
  const eventos = await consultar(
    `SELECT carga, usuario_id AS quien FROM plataforma.outbox
      WHERE tipo = 'folios.salida-anticipada' AND carga->>'reservaId' = $1`,
    [id],
  );
  const carga = {
    ...{ reservaId: id, huespedId: null, numero: expect.any(Number) as number },
    anterior: { salida: dia(2), total: '360000.00' },
    nueva: { salida: dia(0), total: '120000.00' },
  };
  expect(eventos).toEqual([{ carga, quien: eva!.cuentaId }]);
});

it('20 por minuto y cuenta, y a otra no le estorba', async () => {
  const [quien] = await recepcionistas(1);
  const redes = Array.from({ length: 5 }, () => enSede(quien!.token));
  const rs = await Promise.all(Array.from({ length: 25 }, (_, i) => irse(redes[i % 5]!, id, {})));
  expect(estados(rs)).toEqual({ 400: 20, 429: 5 });
  sinFuga(await irse(rosa!.llamar, id), 200, 'otra cuenta');
});

it('ni un 500 ni nombres de la base en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  expect(registroDesde(marca)).not.toMatch(FUGA_SALIDAS);
});
