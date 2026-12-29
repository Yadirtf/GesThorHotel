import { describe, expect, it } from 'vitest';

import { leerDocumentoDe } from './documento-leido';
import { digitoDe } from './franja';

const HOY = new Date(2026, 11, 29);
const leer = (franja: readonly string[]) => leerDocumentoDe(franja.join('\n'), HOY);

/** Una cédula digital de una persona inventada, con sus dígitos de control. */
function tarjeta({
  emite = 'ICCOL',
  nacio = '880412',
  pais = 'COL',
  numero = '1098764321',
  nombre = 'PENARANDA<GOMEZ<<MARIA<DE<LOS',
} = {}): string[] {
  const una = `${emite}004172014${digitoDe('004172014')}`.padEnd(30, '<');
  const inicio = `${nacio}${digitoDe(nacio)}F330814${digitoDe('330814')}${pais}${numero.padEnd(11, '<')}`;
  const todo = una.slice(5) + inicio.slice(0, 7) + inicio.slice(8, 15) + inicio.slice(18);
  return [una, inicio + digitoDe(todo), nombre.padEnd(30, '<')];
}

describe('la franja de la cédula digital', () => {
  it('da el número de la persona, no el de la tarjeta', () => {
    expect(leer(tarjeta())).toEqual({
      tipo: 'cc',
      numero: '1098764321',
      nombres: 'Maria de los',
      apellidos: 'Penaranda Gomez',
      deFranja: true,
    });
  });

  it('el año que no ha llegado es del siglo pasado', () => {
    expect(leer(tarjeta({ nacio: '270101' }))).not.toBeNull();
    expect(leer(tarjeta({ nacio: '081229' }))).not.toBeNull();
  });

  it.each([
    ['es de un menor', { nacio: '081230' }],
    ['la expidió otro país', { emite: 'I<PER' }],
    ['es de un extranjero', { pais: 'VEN' }],
    ['no trae el número de la persona', { numero: '' }],
    ['el número trae letras', { numero: '10987A4321' }],
    ['no trae nombre', { nombre: '' }],
  ])('no lee si %s', (_caso, cambio) => {
    expect(leer(tarjeta(cambio))).toBeNull();
  });

  it('una cifra mal leída no pasa', () => {
    const [una = '', dos = '', tres = ''] = tarjeta();
    expect(leer([una, dos.replace('1098764321', '1098764327'), tres])).toBeNull();
    expect(leer([una.replace('004172014', '004172074'), dos, tres])).toBeNull();
  });
});

describe('la franja del pasaporte', () => {
  // El ejemplo público de la norma OACI 9303.
  const [UNA, DOS] = [
    'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
    'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
  ];

  it('sirve de cualquier país', () => {
    expect(leer([UNA, DOS])).toEqual({
      tipo: 'pasaporte',
      numero: 'L898902C3',
      nombres: 'Anna Maria',
      apellidos: 'Eriksson',
      deFranja: true,
    });
  });

  it('quien tiene un solo nombre lo lleva como nombre', () => {
    const sola = 'P<UTOSUKARNO'.padEnd(44, '<');
    expect(leer([sola, DOS])).toMatchObject({ nombres: 'Sukarno', apellidos: '' });
  });

  it.each([
    ['le falta un renglón', [UNA]],
    ['es una visa', [UNA.replace('P', 'V'), DOS]],
    ['un renglón está cortado', [UNA, DOS.slice(1)]],
    ['un dígito no cuadra', [UNA, DOS.replace('740812', '740813')]],
  ])('no lee si %s', (_caso, franja) => {
    expect(leer([...franja, ''].slice(0, Math.max(2, franja.length)))).toBeNull();
  });
});
