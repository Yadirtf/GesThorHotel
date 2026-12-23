import { setTimeout as esperar } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  administradoras,
  anular,
  niega,
  quitarAdministradoras,
  sinFuga,
  type Tipo,
} from './apoyo-anular';
import { desdeHoy, limpiarFolios, sinAnotar, ver } from './apoyo-folios';
import { estados } from './apoyo-habitaciones';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto puede anular una persona (#87): 20 por minuto y 200 por hora, sumando consumos y pagos. */
const { hotelA } = inject('entorno');
let jefas: Empleado[];
let ana: Empleado;
let id: string;

usarIpsDesde(6144);
beforeAll(async () => {
  await limpiarFolios();
  const { tipoId } = await enVenta(await como('dueno'), 2);
  jefas = await administradoras(3);
  ana = (await recepcionistas(1))[0]!;
  id = await desdeHoy(ana.llamar, tipoId);
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

/** De diez en diez, cambiando de red como quien quiere saltarse el límite por IP. */
async function rotando({ token }: Empleado, veces: number, tipo: Tipo): Promise<Respuesta[]> {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(token, hotelA.sedeId);
    const diez = Array.from({ length: 10 }, () => anular(llamar, id, tipo, randomUUID()));
    rs.push(...(await Promise.all(diez)));
  }
  return rs;
}
const vuelve = async ({ token }: Empleado, tipo: Tipo) =>
  (await anular(conToken(token, hotelA.sedeId), id, tipo, randomUUID())).estado;

it(
  'las dos rutas gastan el mismo cupo, también buscando ids al azar, y otra persona sigue',
  () =>
    sinAnotar(async () => {
      const [normal, abusa, otra] = jefas as [Empleado, Empleado, Empleado];
      expect(estados(await rotando(normal, 10, 'consumos'))).toEqual({ 404: 10 });
      const pagos = await rotando(normal, 20, 'pagos');
      expect(estados(pagos)).toEqual({ 404: 10, 429: 10 });
      const frenada = pagos.find((r) => r.estado === 429)!;
      niega(frenada, 429, 'solicitud.limite_cuenta');
      expect(await vuelve(normal, 'consumos')).toBe(429);
      sinFuga(await ver(normal.llamar, id), 200, 'ver la cuenta sigue');

      // 210 en un minuto: 20 pasan, y el resto cuenta para la hora.
      const muchas = [
        ...(await rotando(abusa, 110, 'pagos')),
        ...(await rotando(abusa, 100, 'consumos')),
      ];
      expect(estados(muchas)).toEqual({ 404: 20, 429: 190 });
      expect(await vuelve(otra, 'pagos')).toBe(404);

      await esperar(61_000);
      expect([await vuelve(normal, 'pagos'), await vuelve(abusa, 'pagos')]).toEqual([404, 429]);
      expect(await vuelve(abusa, 'consumos')).toBe(429);
    }),
  120_000,
);

it('lo que recepción no puede no le gasta el cupo de lo que sí', () =>
  sinAnotar(async () => {
    expect(estados(await rotando(ana, 30, 'pagos'))).toEqual({ 403: 30 });
    expect(await vuelve(ana, 'consumos')).toBe(404);
  }));
