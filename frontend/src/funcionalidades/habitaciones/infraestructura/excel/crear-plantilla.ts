import { strToU8, zipSync } from 'fflate';

import { ENCABEZADOS } from '../../dominio/columnas';
import { MAXIMO_HABITACIONES } from '../../dominio/inventario';

const CABEZA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PAQUETE = 'http://schemas.openxmlformats.org/package/2006';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HOJA = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Estilos por posición: 0 normal, 1 encabezado, 2 texto (así «001» y «1-2» quedan como se escriben). */
const ESTILOS = `<styleSheet xmlns="${HOJA}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4D3A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const escapar = (texto: string): string =>
  texto.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? '&quot;');

/** Como texto: un nombre que empiece por «=» no se vuelve fórmula. */
const celda = (ref: string, texto: string, estilo: number): string =>
  `<c r="${ref}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${escapar(texto)}</t></is></c>`;

function hojaHabitaciones(cuantosTipos: number): string {
  const encabezados = ENCABEZADOS.map((texto, i) => celda(`${'ABC'.charAt(i)}1`, texto, 1)).join(
    '',
  );
  const lista = `<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="C2:C${MAXIMO_HABITACIONES + 1}"><formula1>Tipos!$A$2:$A$${cuantosTipos + 1}</formula1></dataValidation></dataValidations>`;
  return `<worksheet xmlns="${HOJA}"><sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><cols><col min="1" max="2" width="16" style="2" customWidth="1"/><col min="3" max="3" width="32" style="2" customWidth="1"/></cols><sheetData><row r="1">${encabezados}</row></sheetData>${cuantosTipos > 0 ? lista : ''}</worksheet>`;
}

function hojaTipos(tipos: readonly string[]): string {
  const filas = ['Tus tipos de habitación', ...tipos].map(
    (texto, i) => `<row r="${i + 1}">${celda(`A${i + 1}`, texto, i === 0 ? 1 : 2)}</row>`,
  );
  return `<worksheet xmlns="${HOJA}"><cols><col min="1" max="1" width="32" style="2" customWidth="1"/></cols><sheetData>${filas.join('')}</sheetData></worksheet>`;
}

const PARTES = {
  '[Content_Types].xml': `<Types xmlns="${PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TIPO}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${TIPO}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/></Types>`,
  '_rels/.rels': `<Relationships xmlns="${PAQUETE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `<workbook xmlns="${HOJA}" xmlns:r="${OFFICE}"><sheets><sheet name="Habitaciones" sheetId="1" r:id="rId1"/><sheet name="Tipos" sheetId="2" r:id="rId2"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${PAQUETE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${OFFICE}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml': ESTILOS,
};

/** La plantilla con los tipos de la sede en una lista. La lista vive en otra hoja: escrita en la celda, las comas la parten. */
export function crearPlantilla(tipos: readonly string[]): Uint8Array<ArrayBuffer> {
  const partes = {
    ...PARTES,
    'xl/worksheets/sheet1.xml': hojaHabitaciones(tipos.length),
    'xl/worksheets/sheet2.xml': hojaTipos(tipos),
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(partes).map(([nombre, xml]) => [nombre, strToU8(CABEZA + xml)]),
    ),
  );
}
