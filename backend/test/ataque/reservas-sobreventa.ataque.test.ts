import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia } from './apoyo-disponibilidad';
import { consultar, estados, FUGA, registroDesde } from './apoyo-habitaciones';
import {
  cruces,
  despedir,
  type Empleado,
  enVenta,
  type Pedido,
  pedido,
  piezas,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Vender dos veces lo mismo (#80): muchas a la vez por la última, y el mismo pedido repetido. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];

usarIpsDesde(5);
beforeAll(async () => {
  await restaurarHoteles();
  personal = await recepcionistas(10);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** Todas a la vez, repartidas entre las cuentas para no chocar con el tope de cada una. */
const aLaVez = (pedidos: readonly Pedido[]): Promise<Respuesta[]> =>
  Promise.all(pedidos.map((p, i) => reservar(personal[i % personal.length]!.llamar, p)));
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Los 503 son la cola llena: reintentables y sin efecto, nunca una venta a medias. */
const soloEstos = (rs: readonly Respuesta[], permitidos: readonly number[]): void => {
  for (const r of rs) {
    expect(permitidos, r.texto).toContain(r.estado);
    expect(r.texto).not.toMatch(FUGA);
    if (r.estado === 503) expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
  }
};
const codigos = (rs: readonly Respuesta[], estado: number) => [
  ...new Set(rs.filter((r) => r.estado === estado).map((r) => r.json?.codigo)),
];
const vendidasDe = async (tipoId: string): Promise<number> =>
  (await consultar('SELECT 1 FROM reservas WHERE tipo_id = $1', [tipoId])).length;

describe('sobreventa: pedidos distintos a la vez', () => {
  it('sesenta por la última habitación: una sola venta y ninguna a medias', async () => {
    const { tipoId } = await enVenta(await como('administrador'), 1);
    const rs = await aLaVez(veces(60, () => pedido(tipoId)));
    soloEstos(rs, [201, 409, 503]);
    expect(estados(rs)[201]).toBe(1);
    expect(codigos(rs, 409)).toEqual(['disponibilidad.agotada']);
    expect(await vendidasDe(tipoId)).toBe(1);
  });

  it('veinte por tres habitaciones con noches que se cruzan: tres por noche y no más', async () => {
    const { tipoId } = await enVenta(await como('administrador'), 3);
    const rs = await aLaVez(
      veces(20, (i) => pedido(tipoId, { entrada: dia(20 + (i % 3)), salida: dia(22 + (i % 3)) })),
    );
    soloEstos(rs, [201, 409]);
    expect(estados(rs)[201]).toBeGreaterThanOrEqual(3);
    expect(await cruces()).toBe(0);
    const [peor] = await consultar<{ n: number }>(
      `SELECT count(*)::int AS n FROM noches_reserva n JOIN reservas r ON r.id = n.reserva_id
        WHERE r.tipo_id = $1 GROUP BY fecha ORDER BY n DESC LIMIT 1`,
      [tipoId],
    );
    expect(peor?.n).toBe(3);
  });

  it('salida y entrada el mismo día no se cruzan: las dos se venden a la vez', async () => {
    const { tipoId } = await enVenta(await como('administrador'), 1);
    const rs = await aLaVez([
      pedido(tipoId, { entrada: dia(30), salida: dia(32) }),
      pedido(tipoId, { entrada: dia(32), salida: dia(34) }),
    ]);
    expect(estados(rs)).toEqual({ 201: 2 });
  });
});

describe('el mismo pedido repetido', () => {
  it('veinte a la vez desde diez cuentas: la misma respuesta, una reserva y un evento', async () => {
    const { tipoId } = await enVenta(await como('administrador'), 5);
    const p = pedido(tipoId);
    const rs = await aLaVez(veces(20, () => p));
    expect(estados(rs)).toEqual({ 201: 20 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect(await vendidasDe(tipoId)).toBe(1);
  });

  it('el mismo id con veinte pedidos distintos a la vez: gana uno y el resto no vende', async () => {
    const { tipoId } = await enVenta(await como('administrador'), 20);
    const { reservaId } = pedido(tipoId);
    const rs = await aLaVez(
      veces(20, (i) => pedido(tipoId, { reservaId, entrada: dia(40 + i), salida: dia(42 + i) })),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 19 });
    expect(codigos(rs, 409)).toEqual(['reserva.id_en_uso']);
    expect(await vendidasDe(tipoId)).toBe(1);
  });

  it('el reintento de lo ya vendido la devuelve aunque no queden, cambie el precio o el tipo', async () => {
    const admin = await como('administrador');
    const { tipoId } = await enVenta(admin, 1);
    const { llamar } = personal[0]!;
    const p = pedido(tipoId);
    const primera = await reservar(llamar, p);
    expect(primera.estado).toBe(201);
    await consultar('UPDATE tarifas_base SET precio = 500000 WHERE tipo_id = $1', [tipoId]);
    expect((await reservar(llamar, p)).json).toEqual(primera.json);
    await consultar('DELETE FROM tarifas_base WHERE tipo_id = $1', [tipoId]);
    expect((await reservar(llamar, p)).json).toEqual(primera.json);
    expect(await vendidasDe(tipoId)).toBe(1);
  });

  it('el mismo id en dos empresas a la vez: cada una vende la suya', async () => {
    const mio = await enVenta(await como('administrador'), 1);
    const ajeno = await enVenta(await como('administrador', 'hotelB'), 1, mio);
    const p = pedido(ajeno.tipoId, { entrada: dia(50), salida: dia(52) });
    const [otro] = await recepcionistas(1, 'hotelB');
    const rs = await Promise.all([
      reservar(personal[0]!.llamar, p),
      reservar(otro!.llamar, p),
      reservar(personal[1]!.llamar, p),
      reservar(otro!.llamar, p),
    ]);
    expect(estados(rs)).toEqual({ 201: 4 });
    expect(rs[0].json?.tipo).toBe(mio.nombre);
    expect(rs[1].json?.tipo).toBe(ajeno.nombre);
  });
});

describe('después de todas las carreras', () => {
  it('cada reserva tiene sus noches, una estadía y un evento; los números no saltan ni se repiten', async () => {
    const mias = await piezas(hotelA.empresaId);
    for (const r of [...mias, ...(await piezas(hotelB.empresaId))])
      expect(r).toMatchObject({ noches: 2, estadias: 1, eventos: 1 });
    expect(mias.map((r) => r.numero)).toEqual(mias.map((_, i) => 1001 + i));
    expect(await cruces()).toBe(0);
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    // Los 503 de la cola llena pueden disparar la alerta de 5xx; ningún otro error es aceptable.
    const errores = registro.split('\n').filter((l) => /"level":(50|60)/.test(l));
    for (const linea of errores) expect(linea).toMatch(/"alerta":"Tasa de errores 5xx/);
  });
});
