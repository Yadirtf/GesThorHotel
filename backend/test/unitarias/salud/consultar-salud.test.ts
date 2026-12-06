import { describe, expect, it } from 'vitest';
import { ConsultarSalud } from '../../../src/modulos/salud/aplicacion/consultar-salud';
import type { SondaDependencia } from '../../../src/modulos/salud/aplicacion/puertos/sonda-dependencia';
import type { EstadoDependencia } from '../../../src/modulos/salud/dominio/estado-salud';

const FECHA = new Date('2026-12-06T12:00:00Z');
const reloj = { ahora: () => FECHA };
const sonda = (nombre: string, estado: EstadoDependencia): SondaDependencia => ({
  revisar: () => Promise.resolve({ nombre, estado }),
});

describe('ConsultarSalud', () => {
  it('informa ok cuando ninguna dependencia está caída', async () => {
    const caso = new ConsultarSalud(
      [sonda('bd', 'ok'), sonda('colas', 'no-configurado')],
      reloj,
      'v1',
    );
    await expect(caso.ejecutar()).resolves.toEqual({
      estado: 'ok',
      version: 'v1',
      fecha: FECHA,
      dependencias: [
        { nombre: 'bd', estado: 'ok' },
        { nombre: 'colas', estado: 'no-configurado' },
      ],
    });
  });

  it('informa degradado si alguna dependencia está caída', async () => {
    const caso = new ConsultarSalud([sonda('bd', 'caido'), sonda('colas', 'ok')], reloj, 'v1');
    expect((await caso.ejecutar()).estado).toBe('degradado');
  });
});
