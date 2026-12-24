import { describe, expect, it } from 'vitest';

import { leerCodigoCedula } from './cedula-leida';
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

const LUZ = { numero: '52876345', nombres: 'María de los Ángeles', apellidos: 'Peñaranda Gómez' };

describe('el código de la cédula amarilla', () => {
  it('da solo el número, los nombres y los apellidos', () => {
    expect(leerCodigoCedula(codigo(), HOY)).toEqual(LUZ);
  });

  it('sirve con un solo nombre y un solo apellido, y con cédulas de diez cifras', () => {
    const uno = { 48: '1098764321', 81: '\0'.repeat(9), 127: '\0'.repeat(14) };
    expect(leerCodigoCedula(codigo(uno), HOY)).toEqual({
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
    expect(leerCodigoCedula(codigo(cambio), HOY)).toBeNull();
  });

  it('el día que cumple 18 ya es una cédula', () => {
    expect(leerCodigoCedula(codigo({ 152: '20081224' }), HOY)).toEqual(LUZ);
  });

  it.each(['', 'FACTURA 123', 'PubDSK_', '\0'.repeat(600)])('no lee «%s»', (otro) => {
    expect(leerCodigoCedula(otro, HOY)).toBeNull();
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

  it('choca otro número u otro nombre', () => {
    expect(noEsDe({ ...vacio, numero: '52876346' }, LUZ)).toBe(true);
    expect(noEsDe({ ...vacio, apellidos: 'Rojas' }, LUZ)).toBe(true);
  });
});
