import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras, anular, quitarAdministradoras } from './apoyo-anular';
import { condiciones } from './apoyo-cambios';
import { aFavor, devolucion, devolver, devueltas, niega, sinFuga } from './apoyo-devolver';
import { cargar, limpiarFolios, rellenarFolio, sinAnotar, turnos, ver } from './apoyo-folios';
import { consultar, estados } from './apoyo-habitaciones';
import { conToken, despedir, type Empleado, enVenta } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuántas devoluciones caben en una reserva y cuántas puede pedir cada persona (#236). */
const { hotelA } = inject('entorno');
const LLENO = 'folio.lleno';
let personal: Empleado[];
let jefa: Empleado;
let tipoId: string;
const alguien = turnos(() => personal.slice(0, 6));

usarIpsDesde(26368);
beforeAll(async () => {
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 5));
  personal = await administradoras(8);
  jefa = personal[7]!;
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

/** `n` devoluciones de un peso, como superusuario. */
const devolverUnPeso = (reservaId: string, n: number) =>
  consultar(
    `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, medio)
     SELECT empresa_id, sede_id, gen_random_uuid(), id, 'pago', -1, 'efectivo'
       FROM reservas, generate_series(1, $2::int) WHERE id = $1`,
    [reservaId, n],
  );

describe('por reserva', () => {
  it('100: de seis a la vez por el último lugar entra una, su reintento responde y anular no abre cupo', async () => {
    const { id } = await aFavor(alguien(), tipoId);
    await devolverUnPeso(id, 99);
    // Todas ven lo mismo, así que cinco pierden por lo visto; la siguiente, por el tope.
    const uno = { monto: '1.00', aFavorVisto: '191901.00' };
    const pedidos = Array.from({ length: 6 }, () => devolucion(uno));
    const rs = await Promise.all(pedidos.map((p) => devolver(alguien(), id, p)));
    expect(estados(rs)).toEqual({ 200: 1, 409: 5 });
    const gano = pedidos[rs.findIndex((r) => r.estado === 200)]!;
    const otra = () => devolucion({ monto: '1.00', aFavorVisto: '191900.00' });
    niega(await devolver(alguien(), id, otra()), 409, LLENO);
    sinFuga(await devolver(alguien(), id, gano), 200, 'reintento');
    sinFuga(await anular(jefa.llamar, id, 'pagos', gano.movimientoId), 200, 'anular en una llena');
    const vista = { monto: '1.00', aFavorVisto: '191901.00' };
    niega(await devolver(alguien(), id, devolucion(vista)), 409, LLENO);
    expect(await devueltas(id)).toEqual([100, 1, 1, 1]);
  });

  it('una llena de pagos y de consumos todavía devuelve, y las devoluciones no gastan cupo de pagos', async () => {
    const { id } = await aFavor(alguien(), tipoId);
    await rellenarFolio(id, 'pago', 99);
    await rellenarFolio(id, 'consumo', 400);
    const saldo = (await ver(alguien(), id)).json?.saldo as string;
    expect(saldo).toBe('-191699.00');
    const todo = devolucion({ monto: saldo.slice(1), aFavorVisto: saldo.slice(1) });
    const r = await devolver(alguien(), id, todo);
    sinFuga(r, 200, 'llena de todo');
    expect(r.json?.saldo).toBe('0.00');
    niega(await cargar(alguien(), id), 409, 'folio.no_admite_consumos');
  });
});

describe('por persona', () => {
  it('20 por minuto aunque cambie de red, y lo rechazado también cuenta', () =>
    sinAnotar(async () => {
      const [abusa, otra] = personal.slice(6) as [Empleado, Empleado];
      const rs: Respuesta[] = [];
      for (let i = 0; i < 4; i += 1) {
        const llamar = conToken(abusa.token, hotelA.sedeId);
        rs.push(
          ...(await Promise.all(
            Array.from({ length: 10 }, () => devolver(llamar, randomUUID(), devolucion())),
          )),
        );
      }
      expect(estados(rs)).toEqual({ 404: 20, 429: 20 });
      niega(
        rs.find((r) => r.estado === 429)!,
        429,
        'solicitud.limite_cuenta',
      );
      sinFuga(await devolver(otra.llamar, randomUUID()), 404, 'otra persona sigue');
    }));
});
