import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  administradoras,
  anulaciones,
  anular,
  conMovimientos,
  niega,
  quitarAdministradoras,
  rutaAnular,
  sinFuga,
  type Tipo,
} from './apoyo-anular';
import { desdeHoy, limpiarFolios, sinAnotar, turnos } from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Motivos, ids y cuerpos hostiles al anular (#87): 4xx sin rastro y nada anotado. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let jefas: Empleado[];
let tipoId: string;
let c: Awaited<ReturnType<typeof conMovimientos>> & { readonly id: string };
const alguien = turnos(() => personal);
const jefa = turnos(() => jefas);
const quien = { consumos: alguien, pagos: jefa };
const TIPOS = ['consumos', 'pagos'] as const;

usarIpsDesde(5120);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 4));
  personal = await recepcionistas(8);
  jefas = await administradoras(6);
  const id = await desdeHoy(alguien(), tipoId);
  c = { id, ...(await conMovimientos(alguien(), id)) };
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

const uno = (tipo: Tipo, cuerpo: unknown, id: string = c[tipo]) =>
  anular(quien[tipo](), c.id, tipo, id, cuerpo);

describe('cuerpos', () => {
  it('un motivo que no está en la lista, vacío, escrito a mano o de otro tipo: 400', () =>
    sinAnotar(async () => {
      for (const motivo of [
        ...['', ' ', 'REPETIDO', 'repetido ', 'repetido\n', 'otro', "repetido'--", 'constructor'],
        ...['__proto__', 'x'.repeat(50_000), `repetido${String.fromCodePoint(0x200b)}`],
        ...[null, 1, true, ['repetido'], { $ne: '' }, undefined],
      ])
        for (const tipo of TIPOS)
          sinFuga(await uno(tipo, { motivo }), 400, JSON.stringify(motivo)?.slice(0, 40) ?? 'sin');
      sinFuga(await uno('consumos', { motivo: 'medio-equivocado' }), 400, 'medio en un consumo');
    }));

  it('campos de más: 400, aunque el motivo sea bueno', () =>
    sinAnotar(async () => {
      for (const extra of [
        ...[{ empresaId: hotelA.empresaId }, { sedeId: hotelA.sedeSinRol }, { monto: '-1.00' }],
        ...[{ movimientoId: c.consumos }, { tipo: 'pago' }, { reservaId: c.id }],
        ...[{ registradoEn: '2020-01-01T00:00:00Z' }, { concepto: 'x' }, { constructor: {} }],
      ])
        for (const tipo of TIPOS)
          sinFuga(await uno(tipo, { motivo: 'repetido', ...extra }), 400, JSON.stringify(extra));
    }));

  it('JSON roto, enorme, con __proto__, de otro tipo o como formulario: 4xx y nunca un 500', () =>
    sinAnotar(async () => {
      const casos: readonly (readonly [string, number, string?])[] = [
        ...(['{', '[]', 'null', '"repetido"', '', '1', '['.repeat(20_000)] as const).map(
          (crudo) => [crudo, 400] as const,
        ),
        ['{"__proto__":{"motivo":"repetido"}}', 400],
        ['{"__proto__":{},"motivo":"repetido"}', 400],
        [`{"motivo":"${'a'.repeat(2_000_000)}"}`, 413],
        ['motivo=repetido', 400, 'application/x-www-form-urlencoded'],
        ['{"motivo":"repetido"}', 400, 'text/plain'],
      ];
      for (const [crudo, estado, tipoDeCuerpo] of casos) {
        const cabeceras = {
          Authorization: `Bearer ${personal[0]!.token}`,
          'X-Gesthor-Sede': hotelA.sedeId,
          ...(tipoDeCuerpo ? { 'Content-Type': tipoDeCuerpo } : {}),
        };
        const ruta = rutaAnular(c.id, 'consumos', c.consumos);
        const r = await pedir('POST', ruta, { crudo, cabeceras, desde: ipNueva() });
        sinFuga(r, estado, crudo.slice(0, 40));
      }
    }));
});

describe('rutas', () => {
  it('ids raros de reserva o de renglón: 404 sin rastro', () =>
    sinAnotar(async () => {
      const raros = (id: string) => [
        ...['x', '0', 'null', '__proto__', '%F0%9F%8F%A8', 'a'.repeat(3000)],
        ...[`${id}'--`, `${id}%00`, `${id}%0a`, `{${id}}`, id.replaceAll('-', '')],
      ];
      const bueno = { motivo: 'repetido' };
      for (const id of raros(c.consumos))
        niega(await uno('consumos', bueno, id), 404, 'folio.movimiento_no_encontrado');
      for (const id of raros(c.id))
        niega(
          await anular(alguien(), id, 'consumos', c.consumos),
          404,
          'folio.reserva_no_encontrada',
        );
    }));

  it('recepción no llega a los pagos escribiendo la ruta de otra forma, ni borra o edita', () =>
    sinAnotar(async () => {
      const [consumos, pagos] = [
        rutaAnular(c.id, 'consumos', c.consumos),
        rutaAnular(c.id, 'pagos', c.pagos),
      ];
      for (const [metodo, ruta] of [
        ...[
          pagos,
          `${pagos}/`,
          pagos.replace('pagos', 'PAGOS'),
          pagos.replace('/pagos', '//pagos'),
        ],
        pagos.replace('/pagos', '/consumos/../pagos'),
        pagos.replace('/pagos', '/consumos%2f..%2fpagos'),
        `${consumos}/../../../pagos/${c.pagos}/anulacion`,
      ]
        .map((r): [string, string] => ['POST', r])
        .concat(
          ['PUT', 'PATCH', 'DELETE', 'GET'].flatMap((m): [string, string][] => [
            [m, consumos],
            [m, pagos],
            [m, consumos.replace('/anulacion', '')],
          ]),
        )) {
        const r = await pedir(metodo, ruta, {
          cuerpo: { motivo: 'repetido' },
          cabeceras: {
            Authorization: `Bearer ${personal[1]!.token}`,
            'X-Gesthor-Sede': hotelA.sedeId,
            'X-HTTP-Method-Override': 'POST',
          },
          desde: ipNueva(),
        });
        expect([403, 404], `${metodo} ${ruta}: ${r.estado} ${r.texto}`).toContain(r.estado);
      }
    }));

  it('en mayúsculas es el mismo renglón: se anula una vez', async () => {
    const id = await desdeHoy(alguien(), tipoId);
    const m = await conMovimientos(alguien(), id);
    for (const [r, x] of [
      [id, m.pagos],
      [id.toUpperCase(), m.pagos.toUpperCase()],
    ] as const)
      expect((await anular(jefa(), r, 'pagos', x)).json?.saldo).toBe('245000.00');
    expect(await anulaciones(id)).toEqual([1, 1]);
  });
});

it('nada de esto dejó errores del servidor ni datos en el registro', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|movimientos_folio|anula_id/));
