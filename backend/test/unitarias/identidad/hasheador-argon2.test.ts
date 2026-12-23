import { describe, expect, it } from 'vitest';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import { Semaforo } from '../../../src/compartido/infraestructura/concurrencia/semaforo';
import { HasheadorArgon2 } from '../../../src/modulos/identidad/infraestructura/hasheador-argon2';

const hasheador = (enEspera = 4) =>
  new HasheadorArgon2(new Semaforo({ maximo: 1, enEspera, esperaMs: 2_000 }));

describe('HasheadorArgon2 con cupo', () => {
  it('compara varias veces con un solo cupo, y sin hash nunca coincide', async () => {
    const h = hasheador(0);
    const guardado = await h.hashear('secreto largo 1');
    const resultados = await h.conCupo(async (comparar) => [
      await comparar(guardado, 'secreto largo 1'),
      await comparar(guardado, 'otro'),
      await comparar(null, 'secreto largo 1'),
      await comparar('no es un hash', 'secreto largo 1'),
    ]);
    expect(resultados).toEqual([true, false, false, false]);
  });

  it('dice que está saturado cuando el siguiente se rechazaría, y se recupera', async () => {
    const h = hasheador(0);
    expect(h.saturado()).toBe(false);
    await h.conCupo(async () => {
      expect(h.saturado()).toBe(true);
      await expect(h.hashear('otra')).rejects.toBeInstanceOf(ServicioSaturado);
    });
    expect(h.saturado()).toBe(false);
  });
});
