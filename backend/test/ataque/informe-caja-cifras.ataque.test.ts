import { afterAll, beforeAll, expect, it } from 'vitest';
import { administradoras, anular } from './apoyo-anular';
import { cerrada, cerrar, conCaja, conteo, explicada } from './apoyo-caja';
import { cancelar, condiciones } from './apoyo-cambios';
import { devolucion, devolverSinAbrir as devolver } from './apoyo-devolver';
import { desdeHoy, pagarSinAbrir as pagar, pago, sinFuga } from './apoyo-folios';
import {
  cajaCerrada,
  cuadra,
  de,
  detalle,
  lista,
  resumen,
  type Resumen,
} from './apoyo-informe-caja';
import { contador } from './apoyo-informes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Que las cifras cuadren con el arqueo pase lo que pase después de cerrar (#110). */
let ana: Empleado;
let jefas: Empleado[];
let mira: Empleado;
let tipoId: string;

usarIpsDesde(56320);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 10));
  [ana] = (await recepcionistas(1)) as [Empleado];
  jefas = await administradoras(4);
  mira = await contador();
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});
const suyo = (total: Resumen, { miembroId }: Empleado) =>
  total.personas.find((p) => p.persona?.miembroId === miembroId)!;
const senales = async (turnoId: string) => {
  const fila = (await lista(mira.llamar)).turnos.find((t) => t.turno.id === turnoId)!;
  return [fila.devolucionesDeQuienCobro, fila.anulaciones];
};

it('devolver y anular devoluciones y pagos después de cerrar: cuadra en cada paso y la señal es la correcta', async () => {
  const [cobra, otra, anula, vigila] = jefas as [Empleado, Empleado, Empleado, Empleado];
  const [caja, deOtra] = [await conCaja(cobra.llamar), await conCaja(otra.llamar)];
  const reserva = await desdeHoy(ana.llamar, tipoId);
  const todo = pago({ medio: 'nequi' });
  sinFuga(await pagar(cobra.llamar, reserva, todo), 200, 'pagar');
  sinFuga(await cancelar(cobra.llamar, reserva, '48000.00'), 200, 'cancelar');
  const d1 = devolucion({ monto: '100000.00' });
  const d2 = devolucion({ monto: '50000.00', medio: 'tarjeta', aFavorVisto: '92000.00' });
  const d3 = devolucion({ monto: '42000.00', aFavorVisto: '42000.00' });
  sinFuga(await devolver(cobra.llamar, reserva, d1), 200, 'la que cobró');
  sinFuga(await devolver(cobra.llamar, reserva, d2), 200, 'la que cobró, por otro medio');
  sinFuga(await devolver(otra.llamar, reserva, d3), 200, 'otra');

  const contado = conteo({ efectivo: '1000.00', tarjeta: '-50000.00', nequi: '239000.00' });
  const motivos = [explicada('efectivo', '51000.00'), explicada('nequi', '-1000.00')];
  expect(cerrada(await cerrar(cobra.llamar, caja, contado, motivos))).toBe(true);
  expect(cerrada(await cerrar(otra.llamar, deOtra, conteo({ efectivo: '8000.00' })))).toBe(true);

  const mirar = async (
    efectivo: string,
    tarjeta: string,
    nequi: string,
    esperadas: readonly number[],
  ) => {
    const suya = await detalle(mira.llamar, caja);
    cuadra(suya);
    const p = suyo(await resumen(mira.llamar), cobra);
    expect(p.medios).toEqual(suya.medios);
    expect(['efectivo', 'tarjeta', 'nequi'].map((m) => de(suya.medios, m))).toEqual([
      ...[efectivo, tarjeta, nequi],
    ]);
    expect(await senales(caja)).toEqual(esperadas);
    const cuentan = suya.devoluciones.filter((d) => d.deQuienCobro && !d.anulada);
    expect([cuentan.length, suya.anulaciones.length]).toEqual(esperadas);
    return suya;
  };
  const NEQUI = '240000 0 0 0 240000 1000 0';
  await mirar('0 0 100000 0 -100000 0 51000', '0 0 50000 0 -50000 0 0', NEQUI, [2, 0]);
  expect(await senales(deOtra)).toEqual([0, 0]);
  expect((await detalle(mira.llamar, deOtra)).devoluciones).toMatchObject([
    { deQuienCobro: false },
  ]);

  sinFuga(await anular(anula.llamar, reserva, 'pagos', d1.movimientoId), 200, 'anular d1');
  await mirar('0 0 100000 100000 0 0 51000', '0 0 50000 0 -50000 0 0', NEQUI, [1, 1]);
  sinFuga(await anular(vigila.llamar, reserva, 'pagos', todo.movimientoId), 200, 'anular el pago');
  // Lo cobró aunque después se anulara: la devolución que sigue en pie se sigue señalando.
  const ultima = await mirar(
    ...(['0 0 100000 100000 0 0 51000', '0 0 50000 0 -50000 0 0'] as const),
    ...(['240000 0 0 -240000 0 1000 0', [1, 2]] as const),
  );
  expect(ultima.anulaciones).toMatchObject([
    { clase: 'pago', monto: '240000.00', persona: { miembroId: vigila.miembroId }, empresa: null },
    { clase: 'devolucion', monto: '100000.00', persona: { miembroId: anula.miembroId } },
  ]);
  cuadra(await detalle(mira.llamar, deOtra));
});

it('cerrar y abrir otra caja antes de devolver no borra la señal', async () => {
  const [cobra] = jefas as [Empleado];
  const reserva = await desdeHoy(ana.llamar, tipoId);
  const primera = await conCaja(cobra.llamar);
  sinFuga(await pagar(cobra.llamar, reserva, pago({ medio: 'tarjeta' })), 200, 'pagar');
  const conTarjeta = conteo({ tarjeta: '240000.00' });
  expect(cerrada(await cerrar(cobra.llamar, primera, conTarjeta))).toBe(true);
  sinFuga(await cancelar(ana.llamar, reserva, '48000.00'), 200, 'cancelar');
  const segunda = await conCaja(cobra.llamar);
  sinFuga(await devolver(cobra.llamar, reserva, devolucion({ medio: 'nequi' })), 200, 'devolver');
  const bien = conteo({ nequi: '-192000.00' });
  expect(cerrada(await cerrar(cobra.llamar, segunda, bien))).toBe(true);
  expect([await senales(primera), await senales(segunda)]).toEqual([
    [0, 0],
    [1, 0],
  ]);
});

it('muchas cajas de la misma persona suman una sola vez cada una y no se compensan entre sí', async () => {
  const [, , , quien] = jefas as [Empleado, Empleado, Empleado, Empleado];
  for (const [contado, valor] of [
    ['49000.00', '-1000.00'],
    ['53000.00', '3000.00'],
  ] as const) {
    const id = await conCaja(quien.llamar);
    const motivo = [explicada('efectivo', valor)];
    const r = await cerrar(quien.llamar, id, conteo({ efectivo: contado }), motivo);
    expect(cerrada(r)).toBe(true);
  }
  await cajaCerrada(quien.llamar);
  const p = suyo(await resumen(mira.llamar), quien);
  expect(p.turnos).toBe(3);
  expect(de(p.medios, 'efectivo')).toBe('0 0 0 0 0 1000 3000');
});
