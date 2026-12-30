import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { limpiarCierres } from './apoyo-cierre';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { consultar, estados } from './apoyo-habitaciones';
import { ANIO, cancelarUnaDeCada, contador, leido, sembrarAnio } from './apoyo-informes';
import type { Llamar } from './apoyo-invitaciones';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Muchos informes de un año a la vez no pueden parar la venta de otro hotel (#110): comparten las conexiones. */
const { hotelA } = inject('entorno');
const [HABITACIONES, CONTADORES, POR_CABEZA, VENTAS] = [50, 4, 14, 10];
let vendedores: Empleado[];
let enB: Awaited<ReturnType<typeof enVenta>>;

usarIpsDesde(55552);
beforeAll(async () => {
  await limpiarCierres();
  await enVenta(await como('dueno'), HABITACIONES);
  await sembrarAnio(hotelA.sedeId);
  await consultar('ANALYZE noches_reserva, estadias, reservas', []);
  enB = await enVenta(await como('dueno', 'hotelB'), VENTAS * 2);
  vendedores = await recepcionistas(4, 'hotelB');
}, 120_000);
afterAll(async () => {
  await despedir();
  await limpiarCierres();
}, 120_000);

const cronometrar = async (trabajo: () => Promise<Respuesta>) => {
  const inicio = performance.now();
  const r = await trabajo();
  return { r, ms: Math.round(performance.now() - inicio) };
};
/** Lo medido, a la vista en la salida: el tope de la prueba es holgado. */
const medido = (que: string) => process.stdout.write(`${que}\n`);
const peor = (medidas: readonly { ms: number }[]) => Math.max(...medidas.map((m) => m.ms));

async function contratar(): Promise<Empleado[]> {
  const nuevos: Empleado[] = [];
  for (let i = 0; i < CONTADORES; i += 1) nuevos.push(await contador());
  return nuevos;
}
/** Ventas de B una tras otra mientras A pide todos sus informes de golpe. */
async function venderBajoCarga(vendedor: Empleado, desde: number) {
  // Personas nuevas en cada tanda: cada una tiene 30 por minuto.
  const contadores = await contratar();
  const redes: Llamar[] = contadores.flatMap(({ token }) =>
    [1, 2].map(() => conToken(token, hotelA.sedeId)),
  );
  const informes = Promise.all(
    Array.from({ length: CONTADORES * POR_CABEZA }, (_, i) =>
      cronometrar(() => redes[i % redes.length]!('GET', ANIO)),
    ),
  );
  const ventas = [];
  for (let i = 0; i < VENTAS; i += 1) {
    const cuerpo = pedido(enB.tipoId, { entrada: dia(desde), salida: dia(desde + 2) });
    ventas.push(await cronometrar(() => reservar(vendedor.llamar, cuerpo)));
  }
  return { informes: await informes, ventas };
}

function sinTumbar({ informes, ventas }: Awaited<ReturnType<typeof venderBajoCarga>>, que: string) {
  medido(`${que}: peor informe ${peor(informes)} ms, peor venta ${peor(ventas)} ms`);
  expect(estados(informes.map((m) => m.r))).toEqual({ 200: CONTADORES * POR_CABEZA });
  for (const { r } of ventas) sinFuga(r, 201, 'venta de B');
  expect(peor(ventas)).toBeLessThan(3_000);
}

it('con un año lleno, el otro hotel sigue vendiendo', async () => {
  const unaNoche = pedido(enB.tipoId, { salida: dia(11), totalVisto: '120000.00' });
  const calma = await cronometrar(() => reservar(vendedores[0]!.llamar, unaNoche));
  sinFuga(calma.r, 201, 'venta en calma');
  const { llamar } = await contador();
  const uno = await cronometrar(() => llamar('GET', ANIO));
  medido(`Sin carga: venta ${calma.ms} ms, informe ${uno.ms} ms, ${uno.r.texto.length} bytes`);
  const { cumplido, porVenir } = leido(uno.r);
  expect(cumplido.vendidas + porVenir.vendidas).toBe(366 * HABITACIONES);
  sinTumbar(await venderBajoCarga(vendedores[1]!, 20), 'Lleno');
});

it('y con una de cada cuatro cancelada con cobro', async () => {
  await cancelarUnaDeCada(4, hotelA.sedeId);
  sinTumbar(await venderBajoCarga(vendedores[2]!, 30), 'Una de cada cuatro');
});

it('y con todo cancelado con cobro, que es lo más caro de leer', async () => {
  await cancelarUnaDeCada(1, hotelA.sedeId);
  const { llamar } = await contador();
  const uno = await cronometrar(() => llamar('GET', ANIO));
  medido(`Todo cancelado, un informe solo: ${uno.ms} ms`);
  expect(leido(uno.r)).toMatchObject({
    ...{ cumplido: { vendidas: 0 }, porVenir: { vendidas: 0 } },
    cobrosPorCancelar: `${183 * HABITACIONES * 40_000}.00`,
  });
  sinTumbar(await venderBajoCarga(vendedores[3]!, 40), 'Todo cancelado');
});
