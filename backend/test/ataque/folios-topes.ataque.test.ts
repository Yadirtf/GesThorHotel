import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  niega,
  pagar,
  pago,
  rellenarFolio,
  sinAnotar,
  sinFuga,
  ver,
} from './apoyo-folios';
import { estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuántos renglones caben en una cuenta y cuánto puede pedir cada persona (#86). */
const { hotelA } = inject('entorno');
let personal: Empleado[];
let tipoId: string;
let id: string;

usarIpsDesde(4096);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 5));
  personal = await recepcionistas(8);
  id = await desdeHoy(personal[0]!.llamar, tipoId);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

/** De diez en diez, cambiando de red como quien quiere saltarse el límite por IP. */
async function rotando(
  { token }: Empleado,
  veces: number,
  intento: (llamar: Llamar) => Promise<Respuesta>,
): Promise<Respuesta[]> {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(token, hotelA.sedeId);
    rs.push(...(await Promise.all(Array.from({ length: 10 }, () => intento(llamar)))));
  }
  return rs;
}

describe('renglones por cuenta', () => {
  it('400 consumos: de seis a la vez por el último lugar entra uno, y su reintento responde', async () => {
    const llena = await desdeHoy(personal[0]!.llamar, tipoId);
    await rellenarFolio(llena, 'consumo', 399);
    const pedidos = personal.slice(0, 6).map(({ llamar }) => ({ llamar, cuerpo: consumo() }));
    const rs = await Promise.all(pedidos.map((p) => cargar(p.llamar, llena, p.cuerpo)));
    expect(estados(rs)).toEqual({ 200: 1, 409: 5 });
    for (const r of rs.filter((x) => x.estado === 409)) niega(r, 409, 'folio.lleno');
    const gano = pedidos[rs.findIndex((r) => r.estado === 200)]!;
    sinFuga(await cargar(gano.llamar, llena, gano.cuerpo), 200, 'reintento con la cuenta llena');
    expect(await anotados(llena)).toHaveLength(400);
    // Llena de consumos, todavía se puede pagar entera.
    const debe = '245399.00';
    const r = await pagar(personal[1]!.llamar, llena, pago({ monto: debe, saldoVisto: debe }));
    sinFuga(r, 200, 'pagar una llena');
    expect(r.json?.saldo).toBe('0.00');
  });

  it('100 pagos: el 101 no entra, aunque falte plata, y los consumos siguen', async () => {
    const llena = await desdeHoy(personal[0]!.llamar, tipoId);
    await rellenarFolio(llena, 'pago', 99);
    const { llamar } = personal[1]!;
    const uno = pago({ monto: '1.00', saldoVisto: '239901.00' });
    sinFuga(await pagar(llamar, llena, uno), 200, 'el 100');
    const otro = pago({ monto: '1.00', saldoVisto: '239900.00' });
    niega(await pagar(llamar, llena, otro), 409, 'folio.lleno');
    sinFuga(await pagar(llamar, llena, uno), 200, 'reintento');
    sinFuga(await cargar(llamar, llena), 200, 'consumo');
    expect(await anotados(llena)).toHaveLength(101);
  });
});

describe('topes por persona, aunque cambie de red', () => {
  it('consumos 30 y pagos 20 por minuto: los rechazos también cuentan y otra persona sigue', () =>
    sinAnotar(async () => {
      const [abusa, otra] = personal.slice(6) as [Empleado, Empleado];
      const consumos = await rotando(abusa, 50, (llamar) => cargar(llamar, id, {}));
      const pagos = await rotando(abusa, 40, (llamar) => pagar(llamar, id, {}));
      expect(estados(consumos)).toEqual({ 400: 30, 429: 20 });
      expect(estados(pagos)).toEqual({ 400: 20, 429: 20 });
      const frenada = consumos.find((r) => r.estado === 429)!;
      sinFuga(frenada, 429, 'frenada');
      expect(frenada.json?.codigo).toBe('solicitud.limite_cuenta');
      sinFuga(await pagar(abusa.llamar, id), 429, 'uno bueno tampoco');
      sinFuga(await pagar(otra.llamar, id, {}), 400, 'otra persona');
    }));

  it('ver la cuenta y ver la reserva: 120 por minuto cada una, también buscando ids al azar', async () => {
    const abusa = personal[4]!;
    const cuentas = await rotando(abusa, 140, (llamar) => ver(llamar, crypto.randomUUID()));
    expect(estados(cuentas)).toEqual({ 404: 120, 429: 20 });
    const reservas = await rotando(abusa, 140, (llamar) =>
      llamar('GET', `${RESERVAS}/${crypto.randomUUID()}`),
    );
    expect(estados(reservas)).toEqual({ 404: 120, 429: 20 });
  });
});

it('ni la cuenta ni la reserva se guardan en el navegador, y vienen con sus cabeceras', async () => {
  const { llamar } = personal[5]!;
  for (const r of [
    await ver(llamar, id),
    await llamar('GET', `${RESERVAS}/${id}`),
    await cargar(llamar, id),
    await pagar(llamar, id, pago({ monto: '1.00', saldoVisto: '245000.00' })),
  ]) {
    sinFuga(r, 200, 'cabeceras');
    expect(r.cabeceras['cache-control']).toContain('no-store');
    expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    expect(r.cabeceras['access-control-allow-origin']).not.toBe('*');
  }
});
