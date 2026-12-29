import { describe, expect, it } from 'vitest';

import { type DocumentoLeido, leerDocumentoDe } from './documento-leido';
import { empezarCon, noEsDe } from './validar-huesped';

const HOY = new Date(2026, 11, 24);

/** El código como lo entrega el lector: campos de ancho fijo rellenos con ceros. */
function codigo(cambios: Readonly<Record<number, string>> = {}): string {
  const campos: Readonly<Record<number, string>> = {
    0: '0300123456',
    24: 'PubDSK_1',
    48: '0052876345',
    58: 'PEÑARANDA',
    81: 'GÓMEZ',
    104: 'MARÍA',
    127: 'DE LOS ÁNGELES',
    150: '0F19880412',
    166: 'O+',
    ...cambios,
  };
  return Object.entries(campos).reduce(
    (texto, [desde, valor]) =>
      texto.slice(0, Number(desde)) + valor + texto.slice(Number(desde) + valor.length),
    '\0'.repeat(531),
  );
}

const LUZ: DocumentoLeido = {
  ...{ tipo: 'cc', numero: '52876345' },
  ...{ nombres: 'María de los Ángeles', apellidos: 'Peñaranda Gómez' },
  deFranja: false,
};

describe('el código de la cédula amarilla', () => {
  it('da solo el número, los nombres y los apellidos', () => {
    expect(leerDocumentoDe(codigo(), HOY)).toEqual(LUZ);
  });

  it('sirve con un solo nombre y un solo apellido, y con cédulas de diez cifras', () => {
    const uno = { 48: '1098764321', 81: '\0'.repeat(9), 127: '\0'.repeat(14) };
    expect(leerDocumentoDe(codigo(uno), HOY)).toEqual({
      ...LUZ,
      numero: '1098764321',
      nombres: 'María',
      apellidos: 'Peñaranda',
    });
  });

  it.each([
    ['no es de la Registraduría', { 24: '00000000' }],
    ['el número no es un número', { 48: '00A2876345' }],
    ['el número trae cifras de otra forma', { 48: '¹²³4567890' }],
    ['no trae nombre', { 104: '\0'.repeat(9) }],
    ['el nombre trae símbolos', { 104: '<b>MAR' }],
    ['la fecha no es una fecha', { 152: 'ABCD0412' }],
    ['es de un menor: es otra clase de documento', { 152: '20081225' }],
  ])('no lee si %s', (_caso, cambio) => {
    expect(leerDocumentoDe(codigo(cambio), HOY)).toBeNull();
  });

  it('el día que cumple 18 ya es una cédula', () => {
    expect(leerDocumentoDe(codigo({ 152: '20081224' }), HOY)).toEqual(LUZ);
  });

  it.each(['', 'FACTURA 123', 'PubDSK_', '\0'.repeat(600)])('no lee «%s»', (otro) => {
    expect(leerDocumentoDe(otro, HOY)).toBeNull();
  });
});

describe('si lo escrito es de esa cédula', () => {
  const vacio = empezarCon('');

  it('no choca lo vacío ni lo mismo escrito de otra forma', () => {
    expect(noEsDe({ ...vacio, telefono: '3001234567' }, LUZ)).toBe(false);
    expect(noEsDe({ ...vacio, numero: '52.876.345', nombres: 'maria de los angeles' }, LUZ)).toBe(
      false,
    );
  });

  it('de la franja, que corta los nombres, sirve el completo si el número es el mismo', () => {
    const cortado = { ...LUZ, nombres: 'Maria de los', deFranja: true };
    const completo = { ...vacio, nombres: 'María de los Ángeles' };
    expect(noEsDe({ ...completo, numero: '52.876.345' }, cortado)).toBe(false);
    expect(noEsDe(completo, cortado)).toBe(true);
  });

  it('choca el mismo número en otro tipo de documento', () => {
    expect(noEsDe({ ...vacio, numero: LUZ.numero, tipoDocumento: 'ce' }, LUZ)).toBe(true);
  });

  it('choca otro número u otro nombre', () => {
    expect(noEsDe({ ...vacio, numero: '52876346' }, LUZ)).toBe(true);
    expect(noEsDe({ ...vacio, apellidos: 'Rojas' }, LUZ)).toBe(true);
  });
});
