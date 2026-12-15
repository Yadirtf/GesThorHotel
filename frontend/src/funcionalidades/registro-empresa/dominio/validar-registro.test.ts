import { describe, expect, it } from 'vitest';

import { VALORES_VACIOS, type ValoresRegistro } from './formulario-registro';
import { leerHabitaciones, validarCampo, validarRegistro } from './validar-registro';
import { verNit } from './vista-nit';

const VALORES_VALIDOS: ValoresRegistro = {
  'empresa.nit': '800.197.268-4',
  'empresa.razonSocial': '  Hotel   Prueba S.A.S. ',
  'sede.nombre': 'Hotel Prueba',
  'sede.departamento': '05',
  'sede.ciudad': '05001',
  'sede.habitaciones': ' 12 ',
  'dueno.nombre': 'Ana Gómez',
  'dueno.correo': ' Ana@Hotel.CO ',
  'dueno.contrasena': 'una frase larga y mía',
};

describe('validarRegistro', () => {
  it('entrega la solicitud con textos colapsados, correo en minúsculas y habitaciones como entero', () => {
    expect(validarRegistro(VALORES_VALIDOS)).toEqual({
      ok: true,
      valor: {
        empresa: { nit: '800.197.268-4', razonSocial: 'Hotel Prueba S.A.S.' },
        sede: { nombre: 'Hotel Prueba', ciudad: 'Medellín, Antioquia', habitaciones: 12 },
        dueno: { nombre: 'Ana Gómez', correo: 'ana@hotel.co', contrasena: 'una frase larga y mía' },
      },
    });
  });

  it('con el formulario vacío marca ocho campos: la ciudad espera al departamento', () => {
    const resultado = validarRegistro(VALORES_VACIOS);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(Object.keys(resultado.error)).toHaveLength(8);
  });

  it('nunca recorta la contraseña: los espacios cuentan', () => {
    const resultado = validarRegistro({ ...VALORES_VALIDOS, 'dueno.contrasena': ' espacios  ' });
    expect(resultado.ok && resultado.valor.dueno.contrasena).toBe(' espacios  ');
  });
});

describe('validarCampo', () => {
  const con = (cambios: Partial<ValoresRegistro>) => ({ ...VALORES_VALIDOS, ...cambios });

  it.each([
    ['empresa.nit', '', 'Escribe el NIT de la empresa'],
    ['empresa.nit', '12AB', 'El NIT debe tener entre 6 y 15 dígitos, sin letras'],
    ['empresa.nit', '800197268-5', 'El dígito de verificación no corresponde al NIT'],
    ['empresa.razonSocial', 'H', 'Escribe la razón social como aparece en el RUT'],
    ['sede.nombre', ' ', 'Escribe el nombre con el que tus huéspedes conocen el hotel'],
    ['sede.departamento', '', 'Elige el departamento'],
    ['sede.ciudad', '', 'Elige la ciudad o municipio'],
    ['sede.ciudad', '86885', 'Elige la ciudad o municipio'],
    ['sede.ciudad', 'Medellín', 'Elige la ciudad o municipio'],
    ['sede.habitaciones', '0', 'Escribe cuántas habitaciones tiene (de 1 a 5.000)'],
    ['dueno.nombre', 'A', 'Escribe tu nombre completo'],
    [
      'dueno.correo',
      'dueña@hotel.co',
      'Escribe un correo válido y sin tildes, como nombre@hotel.com',
    ],
    ['dueno.correo', 'ana@hotel', 'Escribe un correo válido y sin tildes, como nombre@hotel.com'],
    ['dueno.contrasena', 'corta', 'Usa al menos 10 caracteres'],
    ['dueno.contrasena', 'x'.repeat(129), 'Usa como máximo 128 caracteres'],
  ] as const)('%s = "%s" → %s', (campo, valor, mensaje) => {
    expect(validarCampo(campo, con({ [campo]: valor }))).toBe(mensaje);
  });

  it('cuenta tildes y eñes como un carácter, igual que la API', () => {
    expect(validarCampo('dueno.contrasena', con({ 'dueno.contrasena': 'ñañañañaña' }))).toBe(
      undefined,
    );
  });

  it('rechaza una contraseña que contiene el usuario del correo', () => {
    const valores = con({
      'dueno.correo': 'recepcion.hotel@prueba.co',
      'dueno.contrasena': 'mi RECEPCION.HOTEL 2026',
    });
    expect(validarCampo('dueno.contrasena', valores)).toBe(
      'La contraseña no puede contener tu correo',
    );
  });
});

describe('leerHabitaciones', () => {
  it.each([
    ['1', 1],
    ['5000', 5000],
    ['5001', undefined],
    ['12.5', undefined],
    ['1e3', undefined],
    ['-3', undefined],
    ['', undefined],
  ])('"%s" → %s', (texto, esperado) => {
    expect(leerHabitaciones(texto)).toBe(esperado);
  });
});

describe('verNit', () => {
  it('calcula el dígito de verificación mientras se escribe', () => {
    expect(verNit('800197268')).toEqual({ estado: 'valido', legible: '800.197.268-4', digito: 4 });
  });

  it('dice cuál es el dígito correcto si el escrito no corresponde', () => {
    expect(verNit('800.197.268-7')).toEqual({ estado: 'digito-incorrecto', esperado: 4 });
  });

  it('sospecha del dígito de verificación pegado sin guion', () => {
    expect(verNit('9003739134')).toMatchObject({
      estado: 'valido',
      sinUltimoDigito: '900.373.913-4',
    });
    expect(verNit('9003739135')).not.toHaveProperty('sinUltimoDigito');
  });

  it('distingue vacío de incompleto', () => {
    expect(verNit('  ')).toEqual({ estado: 'vacio' });
    expect(verNit('8001')).toEqual({ estado: 'incompleto' });
  });
});
