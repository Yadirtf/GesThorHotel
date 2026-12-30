import { describe, expect, it } from 'vitest';
import { leerMotivo } from '../../../src/modulos/identidad/dominio/motivo-soporte';

const con = (punto: number) => `La caja no cuadra${String.fromCodePoint(punto)}hoy`;

describe('motivo de un acceso de soporte', () => {
  it('sirve si dice algo, sin los espacios de los lados', () => {
    expect(leerMotivo('  La caja no cuadra  ')).toBe('La caja no cuadra');
    expect(leerMotivo('Revisión 12')).toBe('Revisión 12');
    expect(leerMotivo(`Revisar ${'a'.repeat(192)}`)).not.toBeNull();
  });
  it('no sirve corto, en blanco, de puros signos ni de más de 200 letras', () => {
    for (const malo of ['', 'Ayuda', ' '.repeat(30), '.'.repeat(30), 'a'.repeat(201)]) {
      expect(leerMotivo(malo), malo).toBeNull();
    }
  });
  it('no deja saltos ni marcas invisibles o que cambien el orden de lectura', () => {
    for (const punto of [
      0x0a,
      0x00a0 - 1,
      0x200b,
      0x202e,
      0x2066,
      0xfeff,
      0x115f,
      0x1160,
      0x3164,
      0xffa0,
    ]) {
      expect(leerMotivo(con(punto)), punto.toString(16)).toBeNull();
    }
  });
});
