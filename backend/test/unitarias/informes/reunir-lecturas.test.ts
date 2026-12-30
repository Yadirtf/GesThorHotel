import { Dinero, type Fecha } from '@gesthor/dominio';
import { expect, it } from 'vitest';
import { contextoDe } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { reunirLecturas } from '../../../src/modulos/informes/infraestructura/reunir-lecturas';
import { quien } from '../reservas/reservas-en-memoria';

/** El informe de ocupación junta lo que sabe cada módulo, con una conexión a la vez (#110). */
it('pide a cada dueño los mismos días, uno tras otro', async () => {
  const [desde, hasta] = ['2026-12-01', '2026-12-31'] as Fecha[] as [Fecha, Fecha];
  const pasos: string[] = [];
  const responder = async <T>(cual: string, valor: T): Promise<T> => {
    pasos.push(`empieza ${cual}`);
    await new Promise((sigue) => setImmediate(sigue));
    pasos.push(`termina ${cual}`);
    return valor;
  };
  const dia = { vendidas: 3, sinLlegada: 1, ingreso: Dinero.dePesos(540_000n) };
  const cobrosPorCancelar = Dinero.dePesos(36_000n);
  const cerrados = new Map([[desde, 10]]);
  const lecturas = reunirLecturas(
    {
      leer: (_, d, h) =>
        responder(`noches ${d} ${h}`, {
          ...{ dias: [{ fecha: desde, ...dia }], cobrosPorCancelar, primera: desde },
        }),
    },
    {
      leer: (_, d, h) => responder(`cierres ${d} ${h}`, { habitaciones: cerrados, primero: desde }),
    },
    { contar: () => responder('habitaciones', 12) },
  );
  expect(await lecturas.leer(contextoDe(quien), { desde, hasta })).toEqual({
    vendidas: new Map([[desde, dia]]),
    ...{ primeraVendida: desde, cobrosPorCancelar, cerrados, primerCierre: desde, activasHoy: 12 },
  });
  const dias = `${desde} ${hasta}`;
  expect(pasos).toEqual(
    [`noches ${dias}`, `cierres ${dias}`, 'habitaciones'].flatMap((p) => [
      `empieza ${p}`,
      `termina ${p}`,
    ]),
  );
});
