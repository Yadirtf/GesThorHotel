import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { leerContacto } from '../../../src/modulos/huespedes/dominio/responsable';
import {
  cubreCompania,
  cubreFirma,
  textoAutorizacion,
  TEXTOS_AUTORIZACION,
  VERSION_VIGENTE,
} from '../../../src/modulos/huespedes/dominio/textos-autorizacion';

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
          "2026-12-24": "d188926cba4c35b1",
          "2026-12-25": "6ed41219f79702d5",
        }
      `);
  });
  it('lleva los datos del hotel tal cual, sin huecos ni reemplazos dobles', () => {
    const texto = textoAutorizacion(VERSION_VIGENTE, responsable)!;
    expect(texto).toContain('Hotel $& {correo} S.A.S., NIT 900373913, es responsable');
    expect(texto).toContain('Escríbanos a datos@hotel.com o llámenos al +576012345678');
    expect(texto.replace(responsable.razonSocial, '')).not.toMatch(/[{}]/);
  });
  it('solo cubre la empresa quien aceptó un texto que la nombra', () => {
    for (const [version, texto] of Object.entries(TEXTOS_AUTORIZACION)) {
      expect(cubreCompania(version), version).toBe(texto.includes('empresa o agencia'));
    }
    expect(cubreCompania(VERSION_VIGENTE)).toBe(true);
    expect(cubreCompania('2099-01-01')).toBe(false);
  });
  it('solo cubre la firma quien aceptó un texto que la nombra', () => {
    for (const [version, texto] of Object.entries(TEXTOS_AUTORIZACION)) {
      expect(cubreFirma(version), version).toBe(texto.includes('esa firma'));
    }
    expect(cubreFirma('2099-01-01')).toBe(false);
  });
  it('una versión que no existe no tiene texto', () => {
    expect(textoAutorizacion('2020-01-01', responsable)).toBeNull();
    expect(textoAutorizacion('constructor', responsable)).toBeNull();
  });
});
