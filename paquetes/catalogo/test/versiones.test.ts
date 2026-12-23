import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CATALOGO_VIGENTE,
  CODIGOS_RETIRADOS,
  type Catalogo,
  VERSIONES,
  catalogoDeVersion,
  catalogoVigenteEn,
} from '../src/index.js';

/**
 * Huella de cada versión publicada. Si esta prueba falla, alguien editó una versión que ya puede estar
 * contratada: el cambio va en una versión nueva (ADR-0011). Solo se agregan líneas, nunca se cambian. La 2026-12-14, con
 * precios, se retiró antes de que nadie contratara (ADR-0020).
 */
const HUELLAS: Readonly<Record<string, string>> = {
  '2026-12-23': '1a609eedf3ce4daaba29280b96dcc6f4edc2bbae33a61314cfa3eaeecfdd3ac6',
};

const huella = (catalogo: Catalogo): string => {
  const plano = {
    version: catalogo.version,
    ivaConfirmado: catalogo.ivaConfirmado,
    tasaIvaPpm: catalogo.tasaIva.partesPorMillon.toString(),
    diasMaximosPrueba: catalogo.diasMaximosPrueba,
    modulos: catalogo.modulos.map((m) => [
      m.codigo,
      m.nombre,
      m.descripcion,
      m.tipo,
      m.estado,
      m.epica,
      m.dependencias,
    ]),
  };
  return createHash('sha256').update(JSON.stringify(plano)).digest('hex');
};

describe('versiones publicadas del catálogo', () => {
  it.each(VERSIONES.map((c) => [c.version, c] as const))(
    'la versión %s no cambió',
    (version, c) => {
      expect(huella(c)).toBe(HUELLAS[version]);
    },
  );

  it('cada versión tiene huella y van en orden, sin repetirse', () => {
    const versiones = VERSIONES.map((c) => c.version);
    expect(versiones).toEqual(Object.keys(HUELLAS));
    expect(versiones).toEqual([...new Set(versiones)].sort());
  });

  it('la vigente es la última y se encuentra por versión; una desconocida no', () => {
    expect(CATALOGO_VIGENTE).toBe(VERSIONES.at(-1));
    expect(catalogoDeVersion('2026-12-23')).toBe(VERSIONES[0]);
    expect(catalogoDeVersion('1999-01-01')).toBeUndefined();
  });

  it('en una fecha rige la última versión que no es posterior; antes de la primera, ninguna', () => {
    expect(catalogoVigenteEn('2026-12-23')).toBe(VERSIONES[0]);
    expect(catalogoVigenteEn('2030-01-01')).toBe(CATALOGO_VIGENTE);
    expect(catalogoVigenteEn('2026-12-22')).toBeUndefined();
    expect(catalogoVigenteEn('mañana')).toBeUndefined();
  });

  it('las versiones publicadas no se pueden alterar en tiempo de ejecución', () => {
    const [nucleo] = CATALOGO_VIGENTE.modulos;
    expect(Object.isFrozen(VERSIONES)).toBe(true);
    expect(Object.isFrozen(CODIGOS_RETIRADOS)).toBe(true);
    expect(Object.isFrozen(nucleo)).toBe(true);
    expect(Object.isFrozen(nucleo?.dependencias)).toBe(true);
    expect(() => {
      (nucleo as { estado: string }).estado = 'proximamente';
    }).toThrow(TypeError);
    expect(() => (VERSIONES as Catalogo[]).push(CATALOGO_VIGENTE)).toThrow(TypeError);
  });

  it('ninguna versión usa un código retirado ni cambia el significado de un código', () => {
    const nombres = new Map<string, number>();
    for (const catalogo of VERSIONES) {
      for (const modulo of catalogo.modulos) {
        expect(CODIGOS_RETIRADOS).not.toContain(modulo.codigo);
        const epica = nombres.get(modulo.codigo) ?? modulo.epica;
        expect(modulo.epica).toBe(epica);
        nombres.set(modulo.codigo, modulo.epica);
      }
    }
  });

  it('el IVA no está confirmado: la versión vigente no sirve para cobrar todavía', () => {
    expect(CATALOGO_VIGENTE.ivaConfirmado).toBe(false);
  });

  it('hoy todos los opcionales están en camino: la app solo trae el núcleo', () => {
    const disponibles = CATALOGO_VIGENTE.modulos
      .filter((m) => m.tipo === 'opcional' && m.estado === 'disponible')
      .map((m) => m.codigo);
    expect(disponibles).toEqual([]);
  });
});
