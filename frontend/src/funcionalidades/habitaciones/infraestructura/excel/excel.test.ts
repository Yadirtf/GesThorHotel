import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { crearPlantilla } from './crear-plantilla';
import { leerHoja } from './leer-hoja';
import { libroExcel } from './libro-excel';
import { MAXIMO_ABIERTO, MAXIMO_ARCHIVO } from './topes';

const HOJA = 'xl/worksheets/sheet1.xml';
const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';

/** La plantilla con otras partes en vez de las suyas. */
function libro(cambios: Readonly<Record<string, string>>): Uint8Array {
  const partes = unzipSync(crearPlantilla(['Doble']));
  return zipSync({
    ...partes,
    ...Object.fromEntries(Object.entries(cambios).map(([k, v]) => [k, strToU8(v)])),
  });
}
const conFilas = (filas: string, otras: Readonly<Record<string, string>> = {}) =>
  libro({ [HOJA]: `<worksheet ${S}><sheetData>${filas}</sheetData></worksheet>`, ...otras });
const celdas = (bytes: Uint8Array) => {
  const r = leerHoja(bytes);
  if (!r.ok) throw new Error(r.error);
  return r.valor.map(({ fila, celdas: suyas }) => [fila, Object.fromEntries(suyas)] as const);
};
const visto = (texto: string, esFecha = false) => ({ texto, esFecha });

describe('leer un .xlsx', () => {
  it('lee la plantilla que la app entrega', () => {
    expect(celdas(crearPlantilla(['Doble, vista', '=1+1 "A" <&>']))).toEqual([
      [1, { 0: visto('Número'), 1: visto('Piso'), 2: visto('Tipo de habitación') }],
    ]);
  });

  it('entiende textos compartidos, fórmulas, ceros a la izquierda y fechas', () => {
    const bytes = conFilas(
      `<row r="3"><c r="A3" t="s"><v>0</v></c><c r="C3" t="str"><f>A1&amp;"x"</f><v>108</v></c></row>
       <row><c s="1"><v>7</v></c><c s="2"><v>46054</v></c><c s="3"><v>46054</v></c><c><v>101.0</v></c><c s="4"><v>5</v></c></row>
       <row r="9"><c r="A9"/><c r="B9" t="d"><v>2026-02-01</v></c><c r="Z9"><v>1</v></c></row>`,
      {
        'xl/sharedStrings.xml': `<sst ${S}><si><r><t>Caba</t></r><r><t>ña 3</t></r><rPh><t>no</t></rPh></si></sst>`,
        'xl/styles.xml': `<styleSheet ${S}><numFmts><numFmt numFmtId="164" formatCode="000"/><numFmt numFmtId="165" formatCode="d\\-mmm"/><numFmt numFmtId="166" formatCode="0 &quot;hab&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="14"/><xf numFmtId="165"/><xf numFmtId="166"/></cellXfs></styleSheet>`,
      },
    );
    expect(celdas(bytes)).toEqual([
      [3, { 0: visto('Cabaña 3'), 2: visto('108') }],
      [
        4,
        {
          0: visto('007'),
          1: visto('46054', true),
          2: visto('46054', true),
          3: visto('101'),
          4: visto('5'),
        },
      ],
      [9, { 1: visto('2026-02-01', true) }],
    ]);
  });

  it('una celda en la última esquina no reserva memoria ni cuenta', () => {
    expect(celdas(conFilas('<row r="1048576"><c r="XFD1048576"><v>1</v></c></row>'))).toEqual([]);
  });

  it('usa la primera hoja a la vista', () => {
    const base = strFromU8(
      unzipSync(crearPlantilla(['Doble']))['xl/workbook.xml'] ?? new Uint8Array(),
    );
    const oculta = base.replace('name="Habitaciones"', 'name="Habitaciones" state="hidden"');
    expect(celdas(libro({ 'xl/workbook.xml': oculta }))[1]).toEqual([2, { 0: visto('Doble') }]);
  });
});

describe('archivos que no se leen', () => {
  const filas = (n: number) => '<row><c><v>1</v></c></row>'.repeat(n);
  it.each([
    ['un .csv', strToU8('Número;Tipo\n101;Doble'), 'no-es-excel'],
    ['vacío', new Uint8Array(), 'no-es-excel'],
    ['un .xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]), 'no-es-excel'],
    ['otro zip (.docx)', zipSync({ 'word/document.xml': strToU8('<a/>') }), 'no-es-excel'],
    ['un zip cortado', crearPlantilla(['Doble']).slice(0, 600), 'ilegible'],
    ['XML dañado', libro({ [HOJA]: '<worksheet><sheetData>' }), 'ilegible'],
    ['sin hojas', libro({ 'xl/workbook.xml': `<workbook ${S}/>` }), 'ilegible'],
    [
      'una bomba de entidades',
      libro({ [HOJA]: `<!DOCTYPE a [<!ENTITY b "bb">]><worksheet ${S}>&b;</worksheet>` }),
      'ilegible',
    ],
    ['más de mil filas', conFilas(filas(1_001)), 'muy-grande'],
    ['una bomba comprimida', conFilas(' '.repeat(MAXIMO_ABIERTO + 1)), 'muy-grande'],
    ['más de 2 MB', new Uint8Array(MAXIMO_ARCHIVO + 1), 'muy-grande'],
  ])('%s', (_, bytes, motivo) => {
    expect(leerHoja(bytes)).toEqual({ ok: false, error: motivo });
  });

  it.each(['[', '"'])('un formato armado con miles de «%s» no la congela', (signo) => {
    const estilos = `<styleSheet ${S}><numFmts><numFmt numFmtId="164" formatCode='${signo.repeat(1_000_000)}'/></numFmts><cellXfs><xf numFmtId="164"/></cellXfs></styleSheet>`;
    const antes = performance.now();
    expect(
      celdas(conFilas('<row><c s="0"><v>7</v></c></row>', { 'xl/styles.xml': estilos })),
    ).toEqual([[1, { 0: visto('7') }]]);
    expect(performance.now() - antes).toBeLessThan(3_000);
  });

  it('una parte escondida detrás de otra con el mismo nombre no se abre', () => {
    const doble = zipSync({
      'xl/workbook.xml': strToU8('<a/>'),
      'xl/workbook.xmk': strToU8('<b/>'),
    });
    // La «k» final de cada copia del segundo nombre pasa a ser «l».
    const repetido = doble.map((byte, i) => (byte === 0x6b && doble[i - 1] === 0x6d ? 0x6c : byte));
    expect(leerHoja(repetido)).toEqual({ ok: false, error: 'ilegible' });
  });

  it('un texto enorme se corta en vez de llevarlo por toda la app', () => {
    const [fila] = celdas(conFilas(`<row><c t="str"><v>${'x'.repeat(5_000)}</v></c></row>`));
    expect(fila?.[1][0]?.texto).toHaveLength(250);
  });

  it('con contraseña no dice que no es de Excel', () => {
    const nombre = Array.from('EncryptedPackage', (l) => [l.charCodeAt(0), 0]).flat();
    const bytes = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...nombre]);
    expect(leerHoja(bytes)).toEqual({ ok: false, error: 'ilegible' });
  });

  it('mil filas sí caben', () => {
    expect(celdas(conFilas(filas(1_000)))).toHaveLength(1_000);
  });
});

describe('el archivo elegido', () => {
  it('mira el tamaño antes de traerlo y dice si dejó de estar disponible', async () => {
    const enorme = { size: MAXIMO_ARCHIVO + 1 } as Blob;
    expect(await libroExcel.leer(enorme)).toEqual({ ok: false, error: 'muy-grande' });
    const perdido = {
      size: 1,
      arrayBuffer: () => Promise.reject(new Error('x')),
    } as unknown as Blob;
    expect(await libroExcel.leer(perdido)).toEqual({ ok: false, error: 'ilegible' });
  });

  it('la plantilla sale como .xlsx', async () => {
    const r = await libroExcel.crearPlantilla(['Doble']);
    expect(r.ok && r.valor.type).toMatch(/spreadsheetml/);
  });
});
