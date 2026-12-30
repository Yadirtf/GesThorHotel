import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { noche } from './apoyo-cierre';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { consultar, estados } from './apoyo-habitaciones';
import {
  de,
  detalle,
  fechas,
  lista,
  LISTA,
  resumen,
  RESUMEN,
  sembrarMes,
  unaCaja,
} from './apoyo-informe-caja';
import { contador } from './apoyo-informes';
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
import { limpiarTraslados } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Muchos informes de caja de un mes lleno a la vez no pueden parar la venta de otro hotel (#110, ADR-0043 punto 10). */
const { hotelA } = inject('entorno');
const [CONTADORES, VENTAS, AL_DIA] = [4, 10, 6];
const MES = fechas(noche(-30), noche(0));
let vendedores: Empleado[];
let enB: Awaited<ReturnType<typeof enVenta>>;

usarIpsDesde(56192);
beforeAll(async () => {
  await limpiarTraslados();
  await enVenta(await como('dueno'), 1);
  await sembrarMes(hotelA.sedeId, AL_DIA);
  await consultar('ANALYZE movimientos_folio, turnos_caja, arqueos_caja, reservas, estadias', []);
  enB = await enVenta(await como('dueno', 'hotelB'), VENTAS * 2);
  vendedores = await recepcionistas(5, 'hotelB');
}, 120_000);
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
}, 120_000);

const cronometrar = async (trabajo: () => Promise<Respuesta>) => {
  const inicio = performance.now();
  const r = await trabajo();
  return { r, ms: Math.round(performance.now() - inicio) };
};
const medido = (que: string) => process.stdout.write(`${que}\n`);
const peor = (medidas: readonly { ms: number }[]) => Math.max(...medidas.map((m) => m.ms));

/** Ventas de B una tras otra mientras cuatro contadores de A piden todo lo que su tope les deja, de golpe. */
async function venderBajoCarga(vendedor: Empleado, desde: number, ruta: string, porCabeza: number) {
  const contadores: Empleado[] = [];
  for (let i = 0; i < CONTADORES; i += 1) contadores.push(await contador());
  const redes: Llamar[] = contadores.flatMap(({ token }) =>
    [1, 2].map(() => conToken(token, hotelA.sedeId)),
  );
  const informes = Promise.all(
    Array.from({ length: CONTADORES * porCabeza }, (_, i) =>
      cronometrar(() => redes[i % redes.length]!('GET', ruta)),
    ),
  );
  const ventas = [];
  for (let i = 0; i < VENTAS; i += 1) {
    const cuerpo = pedido(enB.tipoId, { entrada: dia(desde), salida: dia(desde + 2) });
    ventas.push(await cronometrar(() => reservar(vendedor.llamar, cuerpo)));
  }
  return { informes: await informes, ventas };
}

it('el mes lleno da sus cifras exactas', async () => {
  const { llamar } = await contador();
  const total = await resumen(llamar, RESUMEN + MES);
  const cajas = 31 * AL_DIA;
  expect(total.personas).toMatchObject([{ turnos: cajas }]);
  expect(de(total.medios, 'efectivo')).toBe(
    `${cajas * 1_500_000} 0 ${cajas * 600_000} 0 ${cajas * 900_000} 0 0`,
  );
  const { turnos } = await lista(llamar, LISTA + MES);
  expect(turnos.map((t) => t.devolucionesDeQuienCobro)).toEqual(Array(30).fill(6));
});

it.each([
  ['resumen', 20, 25],
  ['lista', 30, 25],
  ['detalle', 40, 25],
] as const)('%s: el otro hotel sigue vendiendo', async (cual, desde, porCabeza) => {
  const { llamar } = await contador();
  const [una] = (await lista(llamar, LISTA + MES)).turnos;
  await detalle(llamar, una!.turno.id);
  const rutas = { resumen: RESUMEN + MES, lista: LISTA + MES, detalle: unaCaja(una!.turno.id) };
  const solo = await cronometrar(() => llamar('GET', rutas[cual]));
  const vendedor = vendedores[desde / 10 - 1]!;
  const enCalma = pedido(enB.tipoId, { entrada: dia(desde + 5), salida: dia(desde + 7) });
  const calma = await cronometrar(() => reservar(vendedor.llamar, enCalma));
  const { informes, ventas } = await venderBajoCarga(vendedor, desde, rutas[cual], porCabeza);
  medido(
    `${cual}: solo ${solo.ms} ms y venta ${calma.ms} ms; con ${informes.length} a la vez, peor informe ${peor(informes)} ms y peor venta ${peor(ventas)} ms (${ventas.map((v) => v.ms).join(' ')})`,
  );
  // De un hotel va uno y esperan 60: a los demás se les pide que reintenten.
  const { 200: bien = 0, 503: luego = 0 } = estados(informes.map((m) => m.r));
  expect(bien + luego).toBe(informes.length);
  expect(bien).toBeGreaterThanOrEqual(Math.min(61, informes.length));
  for (const { r } of ventas) sinFuga(r, 201, 'venta de B');
  expect(peor(ventas)).toBeLessThan(3_000);
});

it('lista y detalle a la vez, hasta su tope: la venta aguanta', async () => {
  const { llamar } = await contador();
  const [una] = (await lista(llamar, LISTA + MES)).turnos;
  const tandas = await Promise.all(
    [LISTA + MES, unaCaja(una!.turno.id)].map((ruta, i) =>
      venderBajoCarga(vendedores[i * 4]!, 50 + i * 5, ruta, 30),
    ),
  );
  const ventas = tandas.flatMap((t) => t.ventas);
  medido(`Las dos a la vez, 240: peor venta ${peor(ventas)} ms`);
  for (const { r } of ventas) sinFuga(r, 201, 'venta de B');
  expect(peor(ventas)).toBeLessThan(3_000);
});
