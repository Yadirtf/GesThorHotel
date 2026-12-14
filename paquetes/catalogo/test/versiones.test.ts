import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CATALOGO_VIGENTE,
  CODIGOS_RETIRADOS,
  type Catalogo,
  VERSIONES,
  catalogoDeVersion,
  cotizarPlan,
} from '../src/index.js';
import { pesos } from './ayuda.js';

/**
 * Huella de cada versión publicada. Si esta prueba falla, alguien editó una versión que ya puede estar
 * contratada: el cambio va en una versión nueva (ADR-0011). Solo se agregan líneas, nunca se cambian.
 */
const HUELLAS: Readonly<Record<string, string>> = {
  '2026-12-14': '541aaae9f3c13ef0bd6c8bba629ce9b2fb2e17bd05c671c813c05a7b712e8a42',
};

const huella = (catalogo: Catalogo): string =>
  createHash('sha256').update(JSON.stringify(catalogo)).digest('hex');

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
    expect(catalogoDeVersion('2026-12-14')).toBe(VERSIONES[0]);
    expect(catalogoDeVersion('1999-01-01')).toBeUndefined();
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
    expect(CATALOGO_VIGENTE.provisional).toBe(true);
  });

  it('el núcleo de la vigente cuesta $6.000 por habitación con mínimo de $99.000 por sede', () => {
    const cotizar = (habitaciones: number) => {
      const r = cotizarPlan(CATALOGO_VIGENTE, { sedes: [{ habitaciones, modulos: [] }] });
      return r.ok ? pesos(r.valor.subtotal) : r.error.codigo;
    };
    expect(cotizar(12)).toBe('99000.00');
    expect(cotizar(25)).toBe('150000.00');
  });

  it('hoy solo la facturación electrónica se puede contratar aparte del núcleo', () => {
    const disponibles = CATALOGO_VIGENTE.modulos
      .filter((m) => m.tipo === 'opcional' && m.estado === 'disponible')
      .map((m) => m.codigo);
    expect(disponibles).toEqual(['facturacion-electronica']);
  });
});
