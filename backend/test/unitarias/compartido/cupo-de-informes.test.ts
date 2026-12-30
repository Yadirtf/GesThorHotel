import { expect, it } from 'vitest';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import { conCupoDeInformes } from '../../../src/compartido/infraestructura/concurrencia/cupo-de-informes';

/** Cuántos informes corren a la vez en cada proceso (ADR-0043, punto 10). */
it('de un hotel va uno, entre todos van dos, y la fila llena de uno no cierra la de otro', async () => {
  const empezados: string[] = [];
  const soltar: (() => void)[] = [];
  const pedir = (empresa: string) =>
    conCupoDeInformes(empresa, () => {
      empezados.push(empresa);
      return new Promise<void>((listo) => soltar.push(listo));
    });
  const deA = Array.from({ length: 61 }, () => pedir('a'));
  await expect(pedir('a')).rejects.toBeInstanceOf(ServicioSaturado);
  const [deB, deC] = [pedir('b'), pedir('c')];
  await new Promise((sigue) => setImmediate(sigue));
  expect(empezados).toEqual(['a', 'b']);

  while (empezados.length < 63 || soltar.length > 0) {
    soltar.shift()?.();
    await new Promise((sigue) => setImmediate(sigue));
  }
  await Promise.all([...deA, deB, deC]);
  // El tercer hotel entró apenas hubo lugar, no detrás de los 60 del primero.
  expect(empezados.indexOf('c')).toBeLessThan(5);
});
