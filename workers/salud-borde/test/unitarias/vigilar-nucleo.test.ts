import { describe, expect, it } from 'vitest';
import { type AvisosConexion } from '../../src/aplicacion/puertos/avisos-conexion.js';
import { type RespuestaSonda } from '../../src/aplicacion/puertos/sonda-nucleo.js';
import { VigilarNucleo } from '../../src/aplicacion/vigilar-nucleo.js';
import {
  clasificarRespuesta,
  type ComprobacionConexion,
} from '../../src/dominio/conexion-nucleo.js';

function vigilar(respuesta: RespuestaSonda, tiempos = [1000, 1042]) {
  const avisos: ComprobacionConexion[] = [];
  const registro: AvisosConexion = { informar: (c) => avisos.push(c) };
  const caso = new VigilarNucleo({ comprobar: () => Promise.resolve(respuesta) }, registro, {
    ahoraMs: () => tiempos.shift() ?? 0,
  });
  return { caso, avisos };
}

describe('clasificarRespuesta', () => {
  it.each([
    [200, { estado: 'ok' }, 'conectado'],
    [401, { codigo: 'no-autorizado' }, 'firma-rechazada'],
    [200, { estado: 'degradado' }, 'nucleo-con-fallas'],
    [200, null, 'nucleo-con-fallas'],
    [200, 'ok', 'nucleo-con-fallas'],
    [503, { estado: 'ok' }, 'nucleo-con-fallas'],
    [500, {}, 'nucleo-con-fallas'],
  ])('HTTP %i con %j es %s', (estado, cuerpo, esperado) => {
    expect(clasificarRespuesta(estado, cuerpo)).toBe(esperado);
  });
});

describe('VigilarNucleo', () => {
  it('con el núcleo aceptando la firma informa conectado y la duración', async () => {
    const { caso, avisos } = vigilar({
      tipo: 'respuesta',
      estadoHttp: 200,
      cuerpo: { estado: 'ok' },
    });
    expect(await caso.ejecutar()).toEqual({ estado: 'conectado', duracionMs: 42 });
    expect(avisos).toEqual([{ estado: 'conectado', duracionMs: 42 }]);
  });

  it('sin respuesta del núcleo informa sin-respuesta', async () => {
    const { caso, avisos } = vigilar({ tipo: 'sin-respuesta' });
    expect((await caso.ejecutar()).estado).toBe('sin-respuesta');
    expect(avisos).toHaveLength(1);
  });

  it('una duración negativa (reloj que retrocede) se reporta como 0', async () => {
    const { caso } = vigilar({ tipo: 'sin-respuesta' }, [2000, 1000]);
    expect((await caso.ejecutar()).duracionMs).toBe(0);
  });
});
