import { describe, expect, it } from 'vitest';

import { resumirEstadoServicio, type EstadoServicio } from './estado-servicio';

const base: EstadoServicio = {
  estado: 'ok',
  version: '0.1.0',
  fecha: new Date('2026-12-06T12:00:00Z'),
  dependencias: [
    { nombre: 'base-de-datos', estado: 'ok' },
    { nombre: 'dian', estado: 'no-configurado' },
  ],
};

describe('resumirEstadoServicio', () => {
  it('está operativo si el backend dice ok y nada está caído', () => {
    expect(resumirEstadoServicio(base)).toEqual({
      nivel: 'operativo',
      dependenciasCaidas: [],
      dependenciasSinConfigurar: ['dian'],
    });
  });

  it('se degrada si alguna dependencia está caída aunque el backend diga ok', () => {
    const resumen = resumirEstadoServicio({
      ...base,
      dependencias: [...base.dependencias, { nombre: 'colas', estado: 'caido' }],
    });
    expect(resumen.nivel).toBe('degradado');
    expect(resumen.dependenciasCaidas).toEqual(['colas']);
  });

  it('se degrada si el backend reporta degradado', () => {
    expect(resumirEstadoServicio({ ...base, estado: 'degradado' }).nivel).toBe('degradado');
  });

  it('está operativo sin dependencias', () => {
    expect(resumirEstadoServicio({ ...base, dependencias: [] }).nivel).toBe('operativo');
  });
});
