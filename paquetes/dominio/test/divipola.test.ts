import { describe, expect, it } from 'vitest';

import { DATOS_DIVIPOLA } from '../src/divipola/datos-divipola.js';
import {
  DEPARTAMENTOS,
  lugarDeMunicipio,
  municipioDeNombre,
  municipiosDe,
  nombreLugar,
} from '../src/index.js';

describe('datos DIVIPOLA', () => {
  it('tiene los 33 departamentos y los 1.122 municipios del DANE', () => {
    expect(DEPARTAMENTOS).toHaveLength(33);
    const total = DEPARTAMENTOS.reduce((suma, d) => suma + municipiosDe(d.codigo).length, 0);
    expect(total).toBe(1122);
  });

  it('cada municipio tiene "SSS Nombre" y ningún código se repite', () => {
    const codigos = new Set<string>();
    for (const [codigo, , municipios] of DATOS_DIVIPOLA) {
      expect(codigo).toMatch(/^\d{2}$/);
      for (const municipio of municipios.split('|')) {
        expect(municipio).toMatch(/^\d{3} \S.*\S$/);
        codigos.add(codigo + municipio.slice(0, 3));
      }
    }
    expect(codigos.size).toBe(1122);
  });

  it('ningún lugar supera los 80 caracteres que acepta la API', () => {
    for (const departamento of DEPARTAMENTOS) {
      for (const municipio of municipiosDe(departamento.codigo)) {
        const nombre = nombreLugar(departamento.codigo, municipio.codigo) ?? '';
        expect(Array.from(nombre).length).toBeLessThanOrEqual(80);
      }
    }
  });
});

describe('departamentos y municipios', () => {
  it('los departamentos van en orden alfabético, con tildes donde van', () => {
    expect(DEPARTAMENTOS[0]).toEqual({ codigo: '91', nombre: 'Amazonas' });
    expect(DEPARTAMENTOS.map((d) => d.nombre)).toContain('Bogotá, D.C.');
  });

  it('la capital va primero y el resto en orden alfabético', () => {
    const putumayo = municipiosDe('86');
    expect(putumayo).toHaveLength(13);
    expect(putumayo.slice(0, 3).map((m) => m.nombre)).toEqual(['Mocoa', 'Colón', 'Orito']);
    expect(putumayo).toContainEqual({ codigo: '86885', nombre: 'Villagarzón' });
  });

  it('un departamento que no existe no tiene municipios', () => {
    expect(municipiosDe('00')).toEqual([]);
    expect(municipiosDe('')).toEqual([]);
  });
});

describe('nombreLugar', () => {
  it('une municipio y departamento', () => {
    expect(nombreLugar('86', '86885')).toBe('Villagarzón, Putumayo');
    expect(nombreLugar('05', '05001')).toBe('Medellín, Antioquia');
  });

  it('Bogotá no repite el departamento', () => {
    expect(nombreLugar('11', '11001')).toBe('Bogotá, D.C.');
  });

  it('rechaza un municipio de otro departamento o inexistente', () => {
    expect(nombreLugar('05', '86885')).toBeUndefined();
    expect(nombreLugar('86', '86999')).toBeUndefined();
    expect(nombreLugar('00', '00001')).toBeUndefined();
  });
});

describe('del código al nombre y de vuelta', () => {
  it('el código del municipio basta para el nombre del lugar', () => {
    expect(lugarDeMunicipio('86885')).toBe('Villagarzón, Putumayo');
    expect(lugarDeMunicipio('11001')).toBe('Bogotá, D.C.');
    expect(lugarDeMunicipio('99999')).toBeUndefined();
  });

  it('cada nombre guardado por el registro vuelve a su código, sin ambigüedad', () => {
    let total = 0;
    for (const d of DEPARTAMENTOS) {
      for (const m of municipiosDe(d.codigo)) {
        expect(municipioDeNombre(nombreLugar(d.codigo, m.codigo) ?? '')).toBe(m.codigo);
        total += 1;
      }
    }
    expect(total).toBe(1122);
    expect(municipioDeNombre('Ciudad Gótica, Putumayo')).toBeUndefined();
  });
});
