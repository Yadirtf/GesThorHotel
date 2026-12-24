import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras, quitarAdministradoras } from './apoyo-anular';
import { condiciones } from './apoyo-cambios';
import {
  aFavor,
  devolucion,
  devolver,
  devueltas,
  niega,
  rutaDevolver,
  sinFuga,
} from './apoyo-devolver';
import { folioDe, limpiarFolios, pagar, pago, sinAnotar, turnos } from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import { type Empleado, enVenta } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Montos, cuentas, medios y cuerpos hostiles al devolver (#236): 4xx sin rastro y nada anotado. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let id: string;
const alguien = turnos(() => personal);

usarIpsDesde(25600);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  const { tipoId } = await enVenta(dueno, 2);
  personal = await administradoras(14);
  ({ id } = await aFavor(alguien(), tipoId));
});
afterAll(async () => {
  await quitarAdministradoras();
  await limpiarFolios();
});

const mal = async (cuerpo: unknown) =>
  sinFuga(
    await devolver(alguien(), id, cuerpo),
    400,
    JSON.stringify(cuerpo)?.slice(0, 200) ?? 'sin cuerpo',
  );
const cabeceras = () => ({
  Authorization: `Bearer ${personal[0]!.token}`,
  'X-Gesthor-Sede': hotelA.sedeId,
});

it('monto y lo visto: negativos, con centavos, números, enormes o disfrazados: 400', () =>
  sinAnotar(async () => {
    for (const valor of [
      ...['-1.00', '-192000.00', '0.00', '-0.00', '00.00', '01.00', '0.01', '1.50', '1.0', '1'],
      ...['1.000', '1,00', '+1.00', ' 1.00', '1.00 ', '1.00\n', '1e3', '1e3.00', '0x10.00', ''],
      ...['NaN', 'Infinity', '10000000000000.00', `${'9'.repeat(400)}.00`, '١٩٢.00', '１.00'],
      ...["1.00'; DROP TABLE movimientos_folio; --", `1${String.fromCodePoint(0x200b)}.00`],
      ...[1, 192000, 1.5, -1, null, undefined, true, ['1.00'], { toString: '1.00' }],
    ]) {
      await mal(devolucion({ monto: valor }));
      await mal(devolucion({ aFavorVisto: valor }));
    }
  }));

it('cuenta, medio o id que no existen, vacíos o de otro tipo: 400', () =>
  sinAnotar(async () => {
    for (const cuenta of [0, -1, 6, 1.5, 2 ** 53, 1e308, '1', null, undefined, true, [1], {}])
      await mal(devolucion({ cuenta }));
    for (const medio of [
      ...['', 'cheque', 'EFECTIVO', 'efectivo ', '__proto__', 'constructor', "efectivo'--"],
      ...[null, undefined, 0, ['efectivo'], { $ne: '' }, 'x'.repeat(50_000)],
    ])
      await mal(devolucion({ medio }));
    for (const movimientoId of ['', 'x', 0, null, undefined, `{${id}}`, `${id}'--`, [id]])
      await mal(devolucion({ movimientoId }));
  }));

it('campos de más o de otra ruta: 400, y nada se cuela como pago', () =>
  sinAnotar(async () => {
    for (const extra of [
      ...[{ empresaId: hotelA.empresaId }, { sedeId: hotelA.sedeSinRol }, { reservaId: id }],
      ...[{ tipo: 'pago' }, { anulaId: id }, { anulacion: null }, { motivo: 'repetido' }],
      ...[{ registradoEn: '2020-01-01T00:00:00Z' }, { saldoVisto: '192000.00' }, { concepto: 'x' }],
      ...[{ autoriza: true }, { constructor: {} }],
    ])
      await mal(devolucion(extra));
    for (const cambios of [
      { monto: '-192000.00', saldoVisto: '-192000.00' },
      { monto: '192000.00', saldoVisto: '-192000.00' },
      { monto: '-1.00', saldoVisto: '192000.00' },
    ])
      sinFuga(await pagar(alguien(), id, pago(cambios)), 400, 'devolver por la ruta de pagos');
    const positivo = pago({ monto: '192000.00', saldoVisto: '192000.00' });
    niega(await pagar(alguien(), id, positivo), 409, 'folio.saldo_cambio');
  }));

describe('la petición', () => {
  it('JSON roto, enorme, repetido, con __proto__ o como formulario: 4xx y nunca un 500', () =>
    sinAnotar(async () => {
      const bueno = JSON.stringify(devolucion()).slice(1);
      const casos: readonly (readonly [string, number, string?])[] = [
        ...['{', '[]', 'null', '"x"', '', '1', '['.repeat(20_000), `[{${bueno}]`].map(
          (crudo) => [crudo, 400] as const,
        ),
        [`{"__proto__":{"cuenta":1},${bueno}`, 400],
        [`{"__proto__":{${bueno}}`, 400],
        [`{"constructor":{"prototype":{"a":1}},${bueno}`, 400],
        [`{"x":"${'a'.repeat(2_000_000)}",${bueno}`, 413],
        // De un campo repetido manda el último, y es el que se valida.
        [`{${bueno.slice(0, -1)},"monto":"-1.00"}`, 400],
        ['monto=1.00&cuenta=1', 400, 'application/x-www-form-urlencoded'],
        [`{${bueno}`, 400, 'text/plain'],
      ];
      for (const [crudo, estado, tipo] of casos) {
        const r = await pedir('POST', rutaDevolver(id), {
          crudo,
          cabeceras: { ...cabeceras(), ...(tipo ? { 'Content-Type': tipo } : {}) },
          desde: ipNueva(),
        });
        sinFuga(r, estado, crudo.slice(0, 60));
      }
    }));

  it('ni se consulta, edita, borra ni anula por otra ruta', () =>
    sinAnotar(async () => {
      const ruta = rutaDevolver(id);
      for (const [metodo, camino] of [
        ...['GET', 'PUT', 'PATCH', 'DELETE'].map((m) => [m, ruta] as const),
        ['DELETE', `${ruta}/${id}`],
        ['POST', `${ruta}/${id}/anulacion`],
        ['POST', `${folioDe(id)}/devolucion`],
      ] as const) {
        const r = await pedir(metodo, camino, {
          cuerpo: devolucion(),
          cabeceras: { ...cabeceras(), 'X-HTTP-Method-Override': 'POST' },
          desde: ipNueva(),
        });
        sinFuga(r, 404, `${metodo} ${camino}`);
      }
    }));
});

it('la buena entra después de todo eso, sin guardarse en el navegador', async () => {
  const r = await devolver(alguien(), id, devolucion({ monto: '1.00' }));
  sinFuga(r, 200, 'buena');
  expect(r.cabeceras['cache-control']).toContain('no-store');
  expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
  expect(r.cabeceras['access-control-allow-origin']).not.toBe('*');
  expect(await devueltas(id)).toEqual([1, 0, 1, 0]);
});

it('nada de esto dejó errores del servidor ni datos en el registro', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|movimientos_folio|aFavorVisto/));
