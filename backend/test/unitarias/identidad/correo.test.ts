import { describe, expect, it } from 'vitest';
import { leerCorreo } from '../../../src/modulos/identidad/dominio/correo';

describe('leerCorreo', () => {
  it('normaliza espacios y mayúsculas', () => {
    expect(leerCorreo('  Ana.Gomez+hotel@Hotel.CO ')).toEqual({
      ok: true,
      valor: 'ana.gomez+hotel@hotel.co',
    });
  });

  it.each([
    ['vıctima@hotel.co', 'i sin punto (homógrafo)'],
    ['ana@hotél.co', 'dominio con tilde sin punycode'],
    ['İnfo@hotel.co', 'mayúscula que cambia de largo al pasar a minúscula'],
    ['ana@hotel', 'sin dominio de nivel superior'],
    ['ana @hotel.co', 'con espacio'],
    ['ana@@hotel.co', 'doble arroba'],
  ])('rechaza %s (%s)', (correo) => {
    expect(leerCorreo(correo)).toMatchObject({ ok: false, error: { codigo: 'correo.invalido' } });
  });

  it('acepta un dominio en punycode', () => {
    expect(leerCorreo('ana@xn--hotl-dpa.co').ok).toBe(true);
  });
});
