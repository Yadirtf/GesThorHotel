import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { strToU8, unzipSync, zipSync } from 'fflate';

import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { CENTRO, sedeViva } from './datos-habitaciones';

// Excel y API de ejemplo para subir habitaciones (solo pruebas).
export const ENVIAR = 'POST /api/v1/habitaciones/importaciones';
export const VER = 'GET /api/v1/habitaciones/importaciones/{importacionId}';
export const ULTIMA = 'GET /api/v1/habitaciones/importaciones/ultima';
export const ID = '40000000-0000-4000-8000-000000000001';
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Un .xlsx mínimo con los títulos de la plantilla y estas filas. */
export function excel(...filas: readonly (readonly string[])[]): File {
  const celda = (texto: string) => `<c t="inlineStr"><is><t>${texto}</t></is></c>`;
  const hoja = [['Número', 'Piso', 'Tipo de habitación'], ...filas]
    .map((fila) => `<row>${fila.map(celda).join('')}</row>`)
    .join('');
  const partes = {
    'xl/workbook.xml': `<workbook ${NS} xmlns:r="${REL}"><sheets><sheet name="A" sheetId="1" r:id="a"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="a" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData>${hoja}</sheetData></worksheet>`,
  };
  const zip = zipSync(
    Object.fromEntries(Object.entries(partes).map(([nombre, xml]) => [nombre, strToU8(xml)])),
  );
  return new File([zip], 'habitaciones.xlsx');
}

export const importacion = (cambios: object = {}) => ({
  importacionId: ID,
  estado: 'pendiente',
  cuantas: 2,
  creadas: null,
  demorada: false,
  fallos: [],
  ...cambios,
});

/** Una sede con sus tipos y una API que responde a la carga con lo que diga `estado`. */
export function sedeConCarga(estado: () => object, sede = CENTRO): Manejadores {
  return {
    ...sedeViva(sede),
    [ENVIAR]: () => exito(importacion()),
    [VER]: () => exito(importacion(estado())),
    [ULTIMA]: () => exito({ importacion: null }),
  };
}

/** Los textos de las celdas de un .xlsx que la app entregó. */
export const abrir = (bytes: Uint8Array): string =>
  Object.values(unzipSync(bytes))
    .map((parte) => new TextDecoder().decode(parte))
    .join('');

export const DOS = [
  ['201', '2', 'Matrimonial'],
  ['202', 'Piso 2', 'matrimonial'],
] as const;
export const LISTA = { estado: 'lista', creadas: 2 };
export const RUTA = '/habitaciones/importar';
export const subir = async (archivo: File, etiqueta = 'Elegir archivo') => {
  await userEvent.upload(await screen.findByLabelText(etiqueta), archivo);
};
export const cuerpos = (llamadas: readonly { readonly cuerpo: unknown }[]) =>
  llamadas.map((l) => l.cuerpo as { importacionId: string; filas: object[] });
