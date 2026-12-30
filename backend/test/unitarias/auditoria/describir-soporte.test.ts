import { describe, expect, it } from 'vitest';
import { describirEvento } from '../../../src/modulos/auditoria/dominio/describir-evento';
import { esDeSoporte } from '../../../src/modulos/auditoria/dominio/describir-soporte';

const nombres = { modulo: () => null, companias: new Map(), porId: new Map() };

describe('describir el soporte (#118)', () => {
  it('al entrar dice por qué, y nada más', () => {
    const carga = { accesoId: 'a1', motivo: 'La caja no cuadra' };
    expect(describirEvento('identidad.soporte-iniciado', carga, nombres)).toMatchObject({
      referencia: null,
      cambios: [{ campo: 'motivoSoporte', de: null, antes: null, despues: 'La caja no cuadra' }],
    });
  });

  it('al terminar solo distingue que venció', () => {
    const variante = (cierre: unknown) =>
      describirEvento('identidad.soporte-terminado', { cierre }, nombres).variante;
    expect(variante('vencio')).toBe('vencio');
    for (const cierre of ['salio', 'otro', 'sin-sesion', undefined]) {
      expect(variante(cierre)).toBeNull();
    }
  });

  it('una carga que no se entiende se omite', () => {
    const r = describirEvento('identidad.soporte-iniciado', { motivo: 3 }, nombres);
    expect(r.cambios).toEqual([]);
  });

  it('reconoce solo los suyos', () => {
    expect(esDeSoporte('identidad.soporte-iniciado')).toBe(true);
    expect(esDeSoporte('identidad.sesion-abierta')).toBe(false);
    expect(esDeSoporte('toString')).toBe(false);
  });
});
