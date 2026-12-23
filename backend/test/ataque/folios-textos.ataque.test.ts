import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  pagar,
  pago,
  sinAnotar,
  sinFuga,
  turnos,
} from './apoyo-folios';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo que una persona escribe en la cuenta (#86): invisibles, texto volteado, código y medios inventados. */
const marca = registroDesde().length;
let personal: Empleado[];
let tipoId: string;
let id: string;
const alguien = turnos(() => personal);
const letra = (...codigos: number[]) => String.fromCodePoint(...codigos);

usarIpsDesde(4608);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 3));
  personal = await recepcionistas(4);
  id = await desdeHoy(alguien(), tipoId);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

describe('concepto y medio', () => {
  it('invisibles, bidi, NUL, sustitutos, zalgo, vacío o largo: 400', () =>
    sinAnotar(async () => {
      const invisibles = [
        ...[0, 7, 0x1b, 0x7f, 0xad, 0x200b, 0x200d, 0x200e, 0x200f, 0x202a, 0x202e, 0x2066],
        ...[0x2069, 0x2800, 0x3164, 0xd800, 0xdfff, 0xe000, 0xe0041],
      ].map((c) => `Agua${letra(c)}fria`);
      for (const concepto of [
        ...invisibles,
        ...['', ' ', 'A', '  A  ', '!!', '--', letra(0x1f4a7).repeat(3), 'a'.repeat(81)],
        ...[`Agua${letra(0x301).repeat(9)}`, 'a'.repeat(60_000), `a${' '.repeat(300)}b`],
        ...[5, null, true, [], ['Agua'], { $ne: '' }, undefined],
      ])
        sinFuga(
          await cargar(alguien(), id, consumo({ concepto })),
          400,
          `concepto ${JSON.stringify(concepto)?.slice(0, 40)}`,
        );
    }));

  it('HTML, SQL, fórmulas, tildes separadas y ochenta caracteres raros: se guardan como texto', async () => {
    const otra = await desdeHoy(alguien(), tipoId);
    const casos = [
      ['<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>'],
      ["'); DROP TABLE movimientos; --", "'); DROP TABLE movimientos; --"],
      ['=1+1', '=1+1'],
      // Los separadores de línea y el BOM cuentan como espacio: quedan en uno normal.
      [`Agua${letra(0x2028, 0xfeff, 0x2029)}fria`, 'Agua fria'],
      ['  Cafe\u0301   con \t leche ', 'Café con leche'],
      [letra(0x958).repeat(40), letra(0x958).normalize('NFC').repeat(40)],
      [letra(0x20000).repeat(80), letra(0x20000).repeat(80)],
    ] as const;
    for (const [concepto] of casos) {
      const uno = consumo({ concepto });
      const r = await cargar(alguien(), otra, uno);
      sinFuga(r, 200, concepto);
      const repetido = await cargar(alguien(), otra, uno);
      expect(repetido.json, `reintento de ${concepto}`).toEqual(r.json);
    }
    expect((await anotados(otra)).map((m) => m.concepto)).toEqual(casos.map(([, g]) => g));
    // Lo escrito a mano no llega a la actividad (ADR-0024, punto 10).
    const eventos = await consultar<{ carga: string }>(
      "SELECT carga::text FROM plataforma.outbox WHERE tipo LIKE 'folios.%' AND carga->>'reservaId' = $1",
      [otra],
    );
    expect(eventos).toHaveLength(casos.length);
    for (const { carga } of eventos) expect(carga).not.toMatch(/onerror|DROP|leche|concepto/);
  });

  it('un medio que no existe, vacío o de otro tipo: 400', () =>
    sinAnotar(async () => {
      for (const medio of ['cheque', 'EFECTIVO', 'efectivo ', '', null, 1, ['nequi'], {}])
        sinFuga(await pagar(alguien(), id, pago({ medio })), 400, `medio ${JSON.stringify(medio)}`);
    }));
});

it('nada de esto dejó errores del servidor ni textos en el registro', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|movimientos_folio|onerror/));
