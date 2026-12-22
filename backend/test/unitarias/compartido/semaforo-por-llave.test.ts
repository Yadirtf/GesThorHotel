import { describe, expect, it } from 'vitest';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import { SemaforoPorLlave } from '../../../src/compartido/infraestructura/concurrencia/semaforo-por-llave';

describe('SemaforoPorLlave', () => {
  it('ordena los de una llave, no frena a las demás y olvida las que terminan', async () => {
    const semaforo = new SemaforoPorLlave({ maximo: 1, enEspera: 1, esperaMs: 1_000 });
    let soltar: () => void = () => undefined;
    const enCurso = semaforo.ejecutar('centro', () => new Promise<void>((r) => (soltar = r)));
    const enCola = semaforo.ejecutar('centro', () => Promise.resolve('segundo'));
    await expect(semaforo.ejecutar('centro', () => Promise.resolve())).rejects.toBeInstanceOf(
      ServicioSaturado,
    );
    expect(await semaforo.ejecutar('playa', () => Promise.resolve('libre'))).toBe('libre');
    expect(semaforo.llaves).toBe(1);
    soltar();
    await enCurso;
    expect(await enCola).toBe('segundo');
    await expect(semaforo.ejecutar('norte', () => Promise.reject(new Error('x')))).rejects.toThrow(
      'x',
    );
    expect(semaforo.llaves).toBe(0);
  });
});
