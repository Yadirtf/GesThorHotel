import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  documentosPosibles,
  finalDe,
  leerDocumento,
} from '../../../src/modulos/huespedes/dominio/documento';
import { leerContacto } from '../../../src/modulos/huespedes/dominio/responsable';
import { leerTelefono } from '../../../src/modulos/huespedes/dominio/telefono';
import {
  textoAutorizacion,
  TEXTOS_AUTORIZACION,
  VERSION_VIGENTE,
} from '../../../src/modulos/huespedes/dominio/textos-autorizacion';

describe('número de documento', () => {
  it.each([
    ['cc', '1.082.345.678', '1082345678'],
    ['cc', ' 12 345-678 ', '12345678'],
    ['cc', '0012345678', '12345678'],
    ['cc', '１２３４５', '12345'],
    ['ppt', '5123456', '5123456'],
    ['pasaporte', 'ap 012345', 'AP012345'],
    ['pasaporte', '001234567', '001234567'],
  ] as const)('%s «%s» se guarda como %s', (tipo, texto, numero) => {
    expect(leerDocumento(tipo, texto)).toEqual({ tipo, numero });
  });
  it.each([
    ['cc', ''],
    ['cc', '12'],
    ['cc', '12345678901'],
    ['cc', '12a45'],
    ['cc', '1234\u0000'],
    ['ce', '٣٤٥٦٧'],
    ['pasaporte', 'ABCDEF'],
    ['pasaporte', 'A1'],
    ['pasaporte', 'A1234567890123456'],
    ['pasaporte', "A1' OR 1=1"],
  ] as const)('%s «%s» no sirve', (tipo, texto) => {
    expect(leerDocumento(tipo, texto)).toBeNull();
  });
  it('sin decir el tipo, prueba con cada uno en el que cabe', () => {
    expect(documentosPosibles('1082345678').map((d) => d.tipo)).toEqual([
      'cc',
      'ce',
      'ppt',
      'pasaporte',
    ]);
    expect(documentosPosibles('AP123456').map((d) => d.tipo)).toEqual(['pasaporte']);
    // La cédula sin ceros; el pasaporte los conserva.
    expect(documentosPosibles('0012345')).toContainEqual({ tipo: 'pasaporte', numero: '0012345' });
  });
  it('muestra solo el final, más corto si el número lo es', () => {
    expect(finalDe({ tipo: 'cc', numero: '1082345678' })).toBe('5678');
    expect(finalDe({ tipo: 'cc', numero: '1234567' })).toBe('67');
    expect(finalDe({ tipo: 'cc', numero: '123' })).toBe('23');
  });
});

describe('teléfono', () => {
  it.each([
    ['300 123 4567', '+573001234567'],
    ['(601) 234-5678', '+576012345678'],
    ['+57 300 1234567', '+573001234567'],
    ['573001234567', '+573001234567'],
    ['0057 3001234567', '+573001234567'],
    ['+1 (415) 555-2671', '+14155552671'],
    ['0034 612 345 678', '+34612345678'],
  ])('«%s» es %s', (texto, esperado) => {
    expect(leerTelefono(texto)).toBe(esperado);
  });
  it.each([
    '',
    '3001234',
    '30012345678',
    '1234567890',
    '+57123',
    '57300123456',
    '+0123456789',
    '++573001234567',
    '300123456a',
    `+${'1'.repeat(16)}`,
  ])('«%s» no sirve', (texto) => {
    expect(leerTelefono(texto)).toBeNull();
  });
});

describe('contacto del hotel', () => {
  it('guarda el correo en minúsculas y el teléfono completo', () => {
    expect(leerContacto({ correo: ' Datos@Hotel.com ', telefono: '3001234567' })).toMatchObject({
      ok: true,
      valor: { correo: 'datos@hotel.com', telefono: '+573001234567' },
    });
  });
  it.each([
    '',
    'datos',
    'a@b',
    'a b@c.co',
    'ñ@hotel.com',
    'a@b.co\nBcc: x@y.co',
    `${'a'.repeat(250)}@b.co`,
  ])('rechaza el correo «%s»', (correo) => {
    expect(leerContacto({ correo, telefono: '3001234567' })).toMatchObject({
      ok: false,
      error: { codigo: 'contacto.correo_invalido' },
    });
  });
});

describe('texto de la autorización', () => {
  const responsable = {
    numero: 1,
    razonSocial: 'Hotel $& {correo} S.A.S.',
    nit: '900373913',
    correo: 'datos@hotel.com',
    telefono: '+576012345678',
  };
  // Lo publicado es la prueba de lo que autorizó cada huésped: se agrega otra versión, no se edita esta.
  it('un texto publicado no cambia', () => {
    const huella = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);
    expect(Object.fromEntries(Object.entries(TEXTOS_AUTORIZACION).map(([v, t]) => [v, huella(t)])))
      .toMatchInlineSnapshot(`
      {
        "2026-12-22": "621e19b8f7af3d24",
      }
    `);
  });
  it('lleva los datos del hotel tal cual, sin huecos ni reemplazos dobles', () => {
    const texto = textoAutorizacion(VERSION_VIGENTE, responsable)!;
    expect(texto).toContain('Hotel $& {correo} S.A.S., NIT 900373913, es responsable');
    expect(texto).toContain('Escríbanos a datos@hotel.com o llámenos al +576012345678');
    expect(texto.replace(responsable.razonSocial, '')).not.toMatch(/[{}]/);
  });
  it('una versión que no existe no tiene texto', () => {
    expect(textoAutorizacion('2020-01-01', responsable)).toBeNull();
    expect(textoAutorizacion('constructor', responsable)).toBeNull();
  });
});
