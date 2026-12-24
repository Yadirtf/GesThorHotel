import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia } from './apoyo-disponibilidad';
import { limpiarFolios, pagar, pago, sinFuga, ver } from './apoyo-folios';
import { consultar, estados } from './apoyo-habitaciones';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto se puede leer de la lista de reservas sin anticipo (#94): 200 por respuesta y 60 veces por minuto. */
const LISTA = '/api/v1/folios/sin-garantia';
const { hotelA } = inject('entorno');
let personal: Empleado[];
let sembradas: string[];

usarIpsDesde(23296);
beforeAll(async () => {
  await limpiarFolios();
  const { tipoId, ids } = await enVenta(await como('dueno'), 1);
  personal = await recepcionistas(3);
  // 203 noches seguidas de la misma habitación, desde mañana.
  await consultar(
    `INSERT INTO politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, recibe_ninos, recibe_mascotas)
     VALUES ($1, $2, 1, '15:00', '12:00', true, false) ON CONFLICT DO NOTHING`,
    [hotelA.empresaId, hotelA.sedeId],
  );
  const filas = await consultar<{ id: string }>(
    `WITH n AS (SELECT g, gen_random_uuid() AS id FROM generate_series(0, 202) g),
      r AS (INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
        SELECT $1, $2, id, 5000000 + g, $3, 1, 1 FROM n RETURNING id),
      p AS (INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
        SELECT $1, $2, id, $5::date + g, 120000 FROM n),
      e AS (INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
        SELECT $1, $2, gen_random_uuid(), $4, $5::date + g, $5::date + g + 1, id FROM n)
     SELECT n.id FROM n ORDER BY g`,
    [hotelA.empresaId, hotelA.sedeId, tipoId, ids[0], dia(1)],
  );
  sembradas = filas.map(({ id }) => id);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

const idsDe = (r: Respuesta): string[] =>
  (r.json!.reservas as { reservaId: string }[]).map(({ reservaId }) => reservaId);

describe('más de 200', () => {
  it('vienen las 200 que llegan antes y avisa; al pagar entran las siguientes, sin repetir', async () => {
    const { llamar } = personal[0]!;
    const abono = pago({ monto: '1.00', saldoVisto: '120000.00' });
    for (const [pagadas, hayMas] of [
      [0, true],
      [1, true],
      [2, true],
      [3, false],
      [4, false],
    ] as const) {
      if (pagadas > 0) {
        const id = sembradas[pagadas - 1]!;
        const p = { ...abono, movimientoId: crypto.randomUUID() };
        sinFuga(await pagar(llamar, id, p), 200, 'pagar');
      }
      const r = await llamar('GET', LISTA);
      sinFuga(r, 200, `${pagadas} pagadas`);
      expect(idsDe(r)).toEqual(sembradas.slice(pagadas, pagadas + 200));
      expect(r.json?.hayMas, `${pagadas} pagadas`).toBe(hayMas);
    }
  });

  it('pedir más, otra página o todo no cambia nada', async () => {
    const { llamar } = personal[0]!;
    const base = await llamar('GET', LISTA);
    for (const q of ['limite=1000', 'pagina=2', 'desde=200', 'cursor=x', 'todas=true'])
      expect((await llamar('GET', `${LISTA}?${q}`)).json, q).toEqual(base.json);
  });

  it('veinte a la vez con la lista llena responden todas igual', async () => {
    const { llamar } = personal[1]!;
    const rs = await Promise.all(Array.from({ length: 20 }, () => llamar('GET', LISTA)));
    expect(estados(rs)).toEqual({ 200: 20 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
  });
});

it('60 por minuto y persona, aunque cambie de red; no frena lo demás ni a otra persona', async () => {
  const abusa = personal[2]!;
  const rs: Respuesta[] = [];
  for (let i = 0; i < 80; i += 10) {
    const llamar = conToken(abusa.token, hotelA.sedeId);
    rs.push(...(await Promise.all(Array.from({ length: 10 }, () => llamar('GET', LISTA)))));
  }
  expect(estados(rs)).toEqual({ 200: 60, 429: 20 });
  const frenada = rs.find((r) => r.estado === 429)!;
  sinFuga(frenada, 429, 'frenada');
  expect(frenada.json?.codigo).toBe('solicitud.limite_cuenta');
  expect(frenada.json).not.toHaveProperty('reservas');
  for (const truco of [`${LISTA}?x=1`, `${LISTA}/`]) {
    const r = await conToken(abusa.token, hotelA.sedeId)('GET', truco);
    expect([404, 429], truco).toContain(r.estado);
  }
  sinFuga(await ver(abusa.llamar, sembradas[9]!), 200, 'su cuenta');
  sinFuga(await personal[1]!.llamar('GET', LISTA), 200, 'otra persona');
});
