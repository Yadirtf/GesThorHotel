import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { describe, expect, it } from 'vitest';
import { MODULO_DE_PERMISO } from '../../../src/compartido/dominio/permisos';
import { esEscrituraEnSoloLectura } from '../../../src/compartido/presentacion/filtros/modulo-solo-lectura';
import { RequiereModulo } from '../../../src/compartido/presentacion/seguridad/requiere-modulo.decorador';

describe('módulo exigido por una ruta (ADR-0011)', () => {
  it('un código inventado o el núcleo no compila la ruta: falla al arrancar', () => {
    expect(() => RequiereModulo('lavandria')).toThrow('lavandria');
    expect(() => RequiereModulo('nucleo')).toThrow('nucleo');
    expect(() => RequiereModulo('lavanderia')).not.toThrow();
  });

  it('cada permiso pertenece a un módulo que existe en el catálogo', () => {
    const codigos = Object.values(MODULO_DE_PERMISO);
    expect(codigos.filter((codigo) => !CATALOGO_VIGENTE.buscar(codigo))).toEqual([]);
  });
});

describe('escritura rechazada por la base', () => {
  const enLectura = { acceso: { soloLectura: true } };
  it('solo es un módulo apagado si la petición estaba en solo lectura', () => {
    const error = Object.assign(new Error('x'), { cause: { code: '25006' } });
    expect(esEscrituraEnSoloLectura(error, enLectura)).toBe(true);
    expect(esEscrituraEnSoloLectura({ code: '25006' }, enLectura)).toBe(true);
    expect(esEscrituraEnSoloLectura(error, { acceso: { soloLectura: false } })).toBe(false);
    expect(esEscrituraEnSoloLectura(error, undefined)).toBe(false);
    expect(esEscrituraEnSoloLectura(new Error('otro'), enLectura)).toBe(false);
    expect(esEscrituraEnSoloLectura(null, enLectura)).toBe(false);
  });
});
